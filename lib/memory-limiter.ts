// Sliding-window rate limiter that lives in this server process's memory.
// Used when Upstash isn't configured (local development). It is per process, so on a
// serverless host each instance counts separately: use Upstash for real protection.
// Kept free of Next.js imports so it can be tested on its own.

export type LimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export class MemoryLimiter {
  private hits = new Map<string, number[]>();
  private lastSweep = 0;

  private max: number;
  private windowMs: number;
  private now: () => number;

  constructor(max: number, windowMs: number, now: () => number = Date.now) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
  }

  check(key: string): LimitResult {
    const now = this.now();
    this.sweep(now);
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      const retryMs = recent[0] + this.windowMs - now;
      return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil(retryMs / 1000)) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { ok: true };
  }

  // Drop idle keys now and then so the map can't grow without bound.
  private sweep(now: number) {
    if (now - this.lastSweep < this.windowMs) return;
    this.lastSweep = now;
    const cutoff = now - this.windowMs;
    for (const [key, times] of this.hits) {
      if (times.every((t) => t <= cutoff)) this.hits.delete(key);
    }
  }
}
