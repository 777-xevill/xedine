/**
 * Paddle sends its messages from a short list of addresses, published at https://api.paddle.com/ips (ADR 0068).
 * The webhook accepts a message only from one of them, on top of the signature. The list is read from Paddle, never
 * copied into the code (it can change), and kept for ten minutes. If Paddle's list cannot be read, the check steps
 * aside and the signature alone decides: a lookup outage must never drop a real payment.
 */

const IPS_URL = 'https://api.paddle.com/ips';
const KEEP_MS = 10 * 60 * 1000;

function ipv4ToNumber(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

/** Is this IPv4 address inside one of the CIDR blocks (a bare address counts as /32)? */
export function ipInCidrs(ip: string, cidrs: readonly string[]): boolean {
  const addr = ipv4ToNumber(ip.trim());
  if (addr === null) return false;
  return cidrs.some((cidr) => {
    const [base, bitsText] = cidr.split('/');
    const start = ipv4ToNumber(base ?? '');
    const bits = bitsText === undefined ? 32 : Number(bitsText);
    if (start === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    const size = 2 ** (32 - bits);
    const first = Math.floor(start / size) * size;
    return addr >= first && addr < first + size;
  });
}

/** The address a request really came from: Cloudflare's header first, then the first forwarded address. */
export function callerIp(headers: Headers): string | null {
  const direct = headers.get('cf-connecting-ip');
  if (direct) return direct.trim();
  const forwarded = headers.get('x-forwarded-for');
  return forwarded ? (forwarded.split(',')[0]?.trim() ?? null) : null;
}

let cache: { at: number; cidrs: string[] } | null = null;

/** Paddle's current addresses, or null when they cannot be read right now. */
export async function paddleCidrs(nowMs: number): Promise<string[] | null> {
  if (cache && nowMs - cache.at < KEEP_MS) return cache.cidrs;
  try {
    const res = await fetch(IPS_URL, { signal: AbortSignal.timeout(4_000) });
    if (!res.ok) return cache?.cidrs ?? null;
    const body = (await res.json()) as { data?: { ipv4_cidrs?: unknown } };
    const list = body.data?.ipv4_cidrs;
    if (!Array.isArray(list) || list.length === 0 || !list.every((x) => typeof x === 'string')) {
      return cache?.cidrs ?? null;
    }
    cache = { at: nowMs, cidrs: list as string[] };
    return cache.cidrs;
  } catch {
    return cache?.cidrs ?? null;
  }
}
