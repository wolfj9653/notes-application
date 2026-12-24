import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { clientIpFromForwardedFor } from "./client-ip";
import { logError } from "./log";
import { MemoryLimiter, type LimitResult } from "./memory-limiter";

// Rate limiting for the endpoints worth abusing: log-in, sign-up, password reset and the
// weather lookups that cost API quota. Static assets are never limited (this is called from
// server actions and the weather lookup only, not from proxy.ts).
//
// With UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN set, counts live in Upstash Redis
// and are shared by every server instance. Without them it falls back to per-process memory
// (fine for local development, weak on serverless hosts).

const MIN = 60_000;
const HOUR = 60 * MIN;

type Rule = { max: number; windowMs: number };
type Scope = "ip" | "id" | "global";

// Each action has one rule per scope. A request must pass every rule it supplies a key for.
const RULES = {
  // Attempts of any kind, per client IP and per email (slows password guessing).
  login: { ip: { max: 10, windowMs: 5 * MIN }, id: { max: 5, windowMs: 5 * MIN } },
  signup: { ip: { max: 5, windowMs: HOUR }, id: { max: 3, windowMs: HOUR } },
  // Reset emails: also stops someone flooding an inbox with reset links.
  reset: { ip: { max: 5, windowMs: HOUR }, id: { max: 3, windowMs: HOUR } },
  // Only calls that reach WeatherAPI count; cache hits are free.
  weather: { ip: { max: 10, windowMs: HOUR }, global: { max: 300, windowMs: HOUR } },
} as const satisfies Record<string, Partial<Record<Scope, Rule>>>;

export type LimitedAction = keyof typeof RULES;

const upstashConfigured = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
);
let redis: Redis | null = null;
const limiters = new Map<string, Ratelimit | MemoryLimiter>();
let warned = false;

function limiterFor(action: LimitedAction, scope: Scope, rule: Rule) {
  const name = `${action}:${scope}`;
  let limiter = limiters.get(name);
  if (!limiter) {
    if (upstashConfigured) {
      redis ??= Redis.fromEnv();
      limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(rule.max, `${rule.windowMs} ms`),
        prefix: `notes:rl:${name}`,
        timeout: 1500, // if Upstash is slow or down, let the request through rather than hang
        analytics: false,
      });
    } else {
      if (!warned && process.env.NODE_ENV === "production") {
        warned = true;
        console.warn(
          "Rate limiting: UPSTASH_REDIS_REST_URL/TOKEN not set; using per-process memory, which is weak on serverless hosts.",
        );
      }
      limiter = new MemoryLimiter(rule.max, rule.windowMs);
    }
    limiters.set(name, limiter);
  }
  return limiter;
}

// Identifiers (IPs, emails) are hashed before use as keys, so Redis never holds them in clear.
function keyFor(value: string) {
  return createHmac("sha256", process.env.SUPABASE_SECRET_KEY || "rate-limit")
    .update(value.toLowerCase())
    .digest("hex")
    .slice(0, 32);
}

/** The caller's public IP (see lib/client-ip.ts), or "local" when there isn't one. */
export async function requestIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return (
    clientIpFromForwardedFor(forwarded, Number(process.env.TRUSTED_PROXY_HOPS) || 1) ?? "local"
  );
}

/**
 * Counts one attempt and says whether it may go ahead.
 * `id` is what is being attacked (an email address); `ip` defaults to the caller's own address.
 * If the limiter itself fails, the request is allowed and the error is logged: a Redis outage
 * should not lock everyone out of signing in.
 */
export async function checkLimit(
  action: LimitedAction,
  keys: { id?: string; ip?: string } = {},
): Promise<LimitResult> {
  const rules = RULES[action] as Partial<Record<Scope, Rule>>;
  const checks: [Scope, string][] = [];
  if (rules.ip) checks.push(["ip", keys.ip ?? (await requestIp())]);
  if (rules.id && keys.id) checks.push(["id", keys.id]);
  if (rules.global) checks.push(["global", "all"]);

  let worst: LimitResult = { ok: true };
  for (const [scope, value] of checks) {
    try {
      const limiter = limiterFor(action, scope, rules[scope]!);
      const key = scope === "global" ? value : keyFor(value);
      let result: LimitResult;
      if (limiter instanceof MemoryLimiter) {
        result = limiter.check(key);
      } else {
        const r = await limiter.limit(key);
        result = r.success
          ? { ok: true }
          : { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((r.reset - Date.now()) / 1000)) };
      }
      if (!result.ok && (worst.ok || result.retryAfterSeconds > worst.retryAfterSeconds)) {
        worst = result;
      }
    } catch (error) {
      logError("Rate limiting failed, allowing the request", error);
    }
  }
  return worst;
}

/** "Too many attempts. Try again in 3 minutes." */
export function tooManyMessage(retryAfterSeconds: number) {
  const mins = Math.ceil(retryAfterSeconds / 60);
  const wait = retryAfterSeconds < 60 ? `${retryAfterSeconds} seconds` : `${mins} minute${mins === 1 ? "" : "s"}`;
  return `Too many attempts. Try again in ${wait}.`;
}
