import { headers } from "next/headers";
import { Skeleton } from "@/components/ui/skeleton";
import { clientIpFromForwardedFor } from "@/lib/client-ip";
import { getCurrentWeather } from "@/lib/weather";

// The visitor's public IP, or null on localhost / private networks, where the weather
// lookup falls back to this machine's own public address. Set TRUSTED_PROXY_HOPS to the
// number of proxies you run in front of the app (default 1); see lib/client-ip.ts.
async function visitorIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return clientIpFromForwardedFor(
    forwarded,
    Number(process.env.TRUSTED_PROXY_HOPS) || 1,
  );
}

export function WeatherSkeleton() {
  return (
    <div className="flex items-center gap-2" role="status" aria-label="Loading weather">
      <Skeleton className="size-8 rounded-full" />
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="hidden h-3 w-28 sm:block" />
      </div>
    </div>
  );
}

// Fetches current weather on every page load. Reads request headers, so render it
// inside <Suspense>.
export async function WeatherWidget() {
  const weather = await getCurrentWeather(await visitorIp());

  if (!weather) {
    return <span className="text-xs text-muted-foreground">Weather unavailable</span>;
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
          <span className="hidden font-normal text-muted-foreground sm:inline">
            {" "}
            · {weather.condition}
          </span>
        </p>
        <p className="hidden text-xs text-muted-foreground sm:block">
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
