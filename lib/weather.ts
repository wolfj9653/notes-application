import "server-only";
import { createHmac } from "node:crypto";
import { logError } from "./log";
import { checkLimit } from "./rate-limit";
import { createAdminClient } from "./supabase/admin";

export type Weather = {
  city: string;
  region: string;
  tempF: number;
  tempC: number;
  condition: string;
  iconUrl: string;
};

// How long a cached row counts as fresh. Defaults to one hour;
// WEATHER_CACHE_TTL_SECONDS can shorten it for testing.
const TTL_MS = (Number(process.env.WEATHER_CACHE_TTL_SECONDS) || 3600) * 1000;
// Visitor-location rows older than this are deleted.
const IP_ROW_MAX_AGE_MS = 24 * 60 * 60 * 1000;

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

// What one WeatherAPI call gives us: the weather plus where it is.
type ApiResult = { weather: Weather; cityKey: string; lat: number; lon: number };

type WeatherRow = {
  city_key: string;
  city: string;
  region: string;
  temp_f: number;
  temp_c: number;
  condition: string;
  condition_icon: string;
  fetched_at: string;
};

type IpRow = { city_key: string; lat: number; lon: number; resolved_at: string };

const log = (message: string) => {
  if (process.env.NODE_ENV !== "production") console.info(`Weather: ${message}`);
};

const isFresh = (timestamp: string) =>
  Date.now() - new Date(timestamp).getTime() < TTL_MS;

const toIconUrl = (icon: string) => `https:${icon}`;

function rowToWeather(row: WeatherRow): Weather {
  return {
    city: row.city,
    region: row.region,
    tempF: Number(row.temp_f),
    tempC: Number(row.temp_c),
    condition: row.condition,
    iconUrl: toIconUrl(row.condition_icon),
  };
}

// On localhost there is no visitor IP in the request headers, and WeatherAPI's own
// "auto:ip" guess can be wrong (it placed a Tennessee connection in New York). So look
// up this machine's public IP explicitly and remember it for ten minutes.
let serverIpCache: { ip: string; at: number } | null = null;

async function serverPublicIp(): Promise<string | null> {
  if (serverIpCache && Date.now() - serverIpCache.at < 10 * 60 * 1000) return serverIpCache.ip;
  try {
    const res = await fetch("https://api.ipify.org", {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    const ip = (await res.text()).trim();
    if (!res.ok || !/^[0-9a-f.:]{3,45}$/i.test(ip)) return null;
    serverIpCache = { ip, at: Date.now() };
    return ip;
  } catch {
    return null;
  }
}

// One WeatherAPI.com call. `query` can be a city, "lat,lon", an IP, or "auto:ip".
// The key (WEATHER_API_KEY, no NEXT_PUBLIC_ prefix) never reaches the browser.
async function fetchFromApi(query: string): Promise<ApiResult | null> {
  const key = process.env.WEATHER_API_KEY;
  if (!key) {
    console.error("Weather: WEATHER_API_KEY is not set.");
    return null;
  }

  const url = new URL("https://api.weatherapi.com/v1/current.json");
  url.searchParams.set("key", key);
  url.searchParams.set("q", query);
  url.searchParams.set("aqi", "no");

  try {
    const res = await fetch(url, {
      cache: "no-store",
      // Don't let a slow weather service hold up the page.
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      console.error(`Weather: WeatherAPI returned ${res.status}.`);
      return null;
    }
    const data = await res.json();
    const { name, region, country, lat, lon } = data.location;
    return {
      cityKey: [name, region, country]
        .map((part: string) => part.trim().toLowerCase())
        .join("|"),
      lat,
      lon,
      weather: {
        city: name,
        region,
        tempF: data.current.temp_f,
        tempC: data.current.temp_c,
        condition: data.current.condition.text,
        iconUrl: toIconUrl(data.current.condition.icon),
      },
    };
  } catch (error) {
    logError("Weather: request failed", error);
    return null;
  }
}

// Keyed hash of the visitor's address, so raw IPs are never stored.
function hashSubject(subject: string) {
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "").update(subject).digest("hex");
}

async function saveWeather(admin: AdminClient, result: ApiResult) {
  const { weather, cityKey } = result;
  const { error } = await admin.from("weather_cache").upsert({
    city_key: cityKey,
    city: weather.city,
    region: weather.region,
    // The country is already part of city_key; keep the columns simple.
    country: cityKey.split("|")[2] ?? "",
    temp_f: weather.tempF,
    temp_c: weather.tempC,
    condition: weather.condition,
    condition_icon: weather.iconUrl.replace(/^https:/, ""),
    fetched_at: new Date().toISOString(),
  });
  if (error) logError("Weather: couldn't save to cache", error);
}

async function saveLocation(admin: AdminClient, ipHash: string, result: ApiResult) {
  const { error } = await admin.from("weather_ip_cache").upsert({
    ip_hash: ipHash,
    city_key: result.cityKey,
    lat: result.lat,
    lon: result.lon,
    resolved_at: new Date().toISOString(),
  });
  if (error) logError("Weather: couldn't save location", error);

  // Housekeeping: drop visitor rows nobody has used for a day.
  const cutoff = new Date(Date.now() - IP_ROW_MAX_AGE_MS).toISOString();
  await admin.from("weather_ip_cache").delete().lt("resolved_at", cutoff);
}

async function saveBoth(admin: AdminClient, ipHash: string, result: ApiResult) {
  await Promise.all([saveWeather(admin, result), saveLocation(admin, ipHash, result)]);
}

// Current weather for a visitor, served from the Supabase cache when possible.
//   1. Known visitor + fresh city row  -> cache hit, no API call.
//   2. Known visitor + stale city row  -> one API call, city row refreshed.
//   3. Unknown visitor                 -> one API call that finds the city AND the weather.
// If the API is down, an out-of-date cached row is better than nothing.
// `visitorIp` is null on localhost, where this machine's own public IP is used instead.
export async function getCurrentWeather(visitorIp: string | null): Promise<Weather | null> {
  const subject = visitorIp ?? (await serverPublicIp()) ?? "auto:ip";
  const admin = createAdminClient();

  // Only calls that reach WeatherAPI are rate limited; cache hits cost nothing. When the
  // limit is hit this behaves like the API being down: stale cached weather, or none.
  async function callApi(query: string) {
    const limit = await checkLimit("weather", { ip: subject });
    if (!limit.ok) {
      log("rate limit reached, not calling the API");
      return null;
    }
    return fetchFromApi(query);
  }

  if (!admin) {
    log("no SUPABASE_SECRET_KEY, fetching without a cache");
    return (await callApi(subject))?.weather ?? null;
  }

  try {
    const ipHash = hashSubject(subject);

    const { data: ipRow } = await admin
      .from("weather_ip_cache")
      .select("city_key, lat, lon, resolved_at")
      .eq("ip_hash", ipHash)
      .maybeSingle<IpRow>();

    if (ipRow && isFresh(ipRow.resolved_at)) {
      const { data: row } = await admin
        .from("weather_cache")
        .select("*")
        .eq("city_key", ipRow.city_key)
        .maybeSingle<WeatherRow>();

      if (row && isFresh(row.fetched_at)) {
        log("cache hit"); // no city name: it comes from the visitor's IP
        return rowToWeather(row);
      }

      log("cached weather expired, refreshing");
      const result = await callApi(`${ipRow.lat},${ipRow.lon}`);
      if (result) {
        await saveBoth(admin, ipHash, result);
        return result.weather;
      }
      return row ? rowToWeather(row) : null; // API down: serve the stale row
    }

    log("new or expired visitor location, calling the API");
    const result = await callApi(subject);
    if (result) {
      await saveBoth(admin, ipHash, result);
      return result.weather;
    }

    if (ipRow) {
      const { data: stale } = await admin
        .from("weather_cache")
        .select("*")
        .eq("city_key", ipRow.city_key)
        .maybeSingle<WeatherRow>();
      if (stale) return rowToWeather(stale);
    }
    return null;
  } catch (error) {
    logError("Weather: cache error, fetching without it", error);
    return (await callApi(subject))?.weather ?? null;
  }
}
