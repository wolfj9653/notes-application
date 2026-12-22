-- Weather cache (shared data, not per user). Safe to re-run.
--
-- Only the server may touch these tables, using Supabase's secret key, which
-- bypasses Row Level Security. Browsers and signed-in users get no access at all:
-- RLS is on, there are deliberately NO policies, and table privileges are revoked.

-- One row per city. A row is "fresh" for one hour after fetched_at (checked in code).
create table if not exists public.weather_cache (
  city_key text primary key,            -- "name|region|country", lowercased
  city text not null,
  region text not null default '',
  country text not null default '',
  temp_f numeric not null,
  temp_c numeric not null,
  condition text not null,
  condition_icon text not null,         -- protocol-relative URL from WeatherAPI's CDN
  fetched_at timestamptz not null default now()
);

-- Remembers which city a visitor is in, so a cache hit needs no weather API call.
-- Stores a keyed hash of the visitor's IP address, never the address itself.
create table if not exists public.weather_ip_cache (
  ip_hash text primary key,             -- HMAC-SHA256 of the IP, keyed by the secret key
  city_key text not null,
  lat numeric not null,
  lon numeric not null,
  resolved_at timestamptz not null default now()
);

create index if not exists weather_ip_cache_resolved_at_idx
  on public.weather_ip_cache (resolved_at);

alter table public.weather_cache enable row level security;
alter table public.weather_ip_cache enable row level security;

revoke all on public.weather_cache from anon, authenticated;
revoke all on public.weather_ip_cache from anon, authenticated;

grant select, insert, update, delete on public.weather_cache to service_role;
grant select, insert, update, delete on public.weather_ip_cache to service_role;

notify pgrst, 'reload schema';
