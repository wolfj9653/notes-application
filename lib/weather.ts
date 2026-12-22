import "server-only";

export type Weather = {
  city: string;
  region: string;
  tempF: number;
  tempC: number;
  condition: string;
  iconUrl: string;
};

// Current conditions from WeatherAPI.com. Runs on the server only, so the API key
// (WEATHER_API_KEY, no NEXT_PUBLIC_ prefix) is never sent to the browser.
// `query` can be a city, "lat,lon", an IP address, or "auto:ip".
export async function getCurrentWeather(query: string): Promise<Weather | null> {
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
    return {
      city: data.location.name,
      region: data.location.region,
      tempF: data.current.temp_f,
      tempC: data.current.temp_c,
      condition: data.current.condition.text,
      // The API returns a protocol-relative URL ("//cdn.weatherapi.com/...").
      iconUrl: `https:${data.current.condition.icon}`,
    };
  } catch (error) {
    console.error("Weather: request failed.", error instanceof Error ? error.name : error);
    return null;
  }
}
