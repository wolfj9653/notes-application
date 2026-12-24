import { isIP } from "node:net";

// Helpers for finding the visitor's real, public IP address from request headers.
// Kept free of Next.js imports so the logic is easy to test.

function ipv4Octets(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return octets.every((n) => n >= 0 && n <= 255) ? octets : null;
}

function isPublicIpv4(ip: string): boolean {
  const o = ipv4Octets(ip);
  if (!o) return false;
  const [a, b, c] = o;
  return !(
    a === 0 || // "this" network
    a === 10 || // private
    a === 127 || // loopback
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local
    (a === 172 && b >= 16 && b <= 31) || // private
    (a === 192 && b === 0 && c === 0) || // protocol assignments
    (a === 192 && b === 0 && c === 2) || // documentation
    (a === 192 && b === 168) || // private
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    (a === 198 && b === 51 && c === 100) || // documentation
    (a === 203 && b === 0 && c === 113) || // documentation
    a >= 224 // multicast and reserved
  );
}

function isPublicIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  // IPv4-mapped addresses (::ffff:1.2.3.4): judge the embedded IPv4 address.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(lower);
  if (mapped) return isPublicIpv4(mapped[1]);
  if (lower === "::" || lower === "::1") return false;
  const first = parseInt(lower.split(":")[0] || "0", 16);
  return !(
    (first & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (first & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (first & 0xff00) === 0xff00 || // multicast
    lower.startsWith("2001:db8") // documentation
  );
}

/** True only for a syntactically valid IP that is publicly routable. */
export function isPublicIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPublicIpv4(ip);
  if (version === 6) return isPublicIpv6(ip);
  return false;
}

/**
 * Picks the client IP out of an `x-forwarded-for` header.
 *
 * The LEFT-most entry is whatever the client chose to send, so it can be faked. Each proxy
 * you control appends the address it saw to the RIGHT, so we count from the right:
 * `trustedHops` is how many proxies of yours sit in front of the app (default 1: the
 * entry added by the nearest proxy). Returns null when there is no usable public address
 * (for example on localhost).
 */
export function clientIpFromForwardedFor(
  header: string | null,
  trustedHops = 1,
): string | null {
  if (!header) return null;
  const entries = header.split(",").map((e) => e.trim()).filter(Boolean);
  const hops = Number.isInteger(trustedHops) && trustedHops > 0 ? trustedHops : 1;
  const candidate = entries[entries.length - hops];
  return candidate && isPublicIp(candidate) ? candidate : null;
}
