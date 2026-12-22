import { headers } from "next/headers";
import { getCurrentWeather } from "@/lib/weather";

// True for public IPv4 / IPv6 addresses; false for localhost and private ranges.
function isPublicIp(ip: string) {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return !(
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254)
    );
  }
  if (ip.includes(":")) {
    const lower = ip.toLowerCase();
    return !(
      lower === "::1" ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe80")
    );
  }
  return false;
}

// Locate the visitor by IP. On localhost there is no public IP in the request,
// so fall back to "auto:ip", which uses the server's own public address.
async function weatherQuery() {
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0].trim();
  return forwarded && isPublicIp(forwarded) ? forwarded : "auto:ip";
}

export function WeatherSkeleton() {
  return (
    <div
      className="h-9 w-24 animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800"
      aria-label="Loading weather"
    />
  );
}

// Fetches current weather on every page load. Reads request headers, so render it
// inside <Suspense>.
export async function WeatherWidget() {
  const weather = await getCurrentWeather(await weatherQuery());

  if (!weather) {
    return <span className="text-xs text-zinc-500">Weather unavailable</span>;
  }

  return (
    <div
      className="flex items-center gap-2"
      title={`${weather.condition} in ${weather.city}, ${weather.region} (${Math.round(weather.tempC)}°C)`}
    >
      {/* Plain <img>: the icon is a small external image from WeatherAPI's CDN. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={weather.iconUrl} alt={weather.condition} width={32} height={32} />
      <div className="leading-tight">
        <p className="font-medium">
          {Math.round(weather.tempF)}°F
          <span className="hidden font-normal text-zinc-500 sm:inline">
            {" "}
            · {weather.condition}
          </span>
        </p>
        <p className="hidden text-xs text-zinc-500 sm:block">
          {weather.city} ·{" "}
          {/* Required attribution for WeatherAPI.com's free plan. */}
          <a
            href="https://www.weatherapi.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-foreground"
          >
            WeatherAPI.com
          </a>
        </p>
      </div>
    </div>
  );
}
