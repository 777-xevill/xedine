import { z } from 'zod';

/**
 * Paddle, the card checkout (ADR 0068). Paddle sells Xedine's Starter and Pro plans to a restaurant's card, then
 * tells `/api/webhooks/paddle` when someone has paid, renewed, fallen behind or cancelled. Nothing here touches
 * the database or the clock: the caller passes the time in, so every rule below is tested.
 *
 * Partner is never sold here: it includes the founder's team, so it stays a hand-made sale (`admin_set_subscription`).
 */

/** The database plans a card can buy: the home page's Starter and Pro (the database's `growth` is Pro). */
export type PaidPlan = 'starter' | 'growth';

export type SubStatus = 'trialing' | 'active' | 'past_due' | 'canceled';

const encoder = new TextEncoder();

const toHex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
}

/** Compares two strings in the same time wherever they differ. */
function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Is this message really from Paddle? Its `Paddle-Signature` header is `ts=<seconds>;h1=<hex>` where h1 is
 * HMAC-SHA256 of `<ts>:<raw body>` with the notification destination's secret. A message older or newer than
 * five minutes is refused, so a copied one cannot be replayed later.
 */
export async function verifyPaddleSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowMs: number,
  toleranceSeconds = 300,
): Promise<boolean> {
  if (!header || !secret) return false;
  let ts = '';
  const hashes: string[] = [];
  for (const part of header.split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    const name = part.slice(0, at).trim();
    const value = part.slice(at + 1).trim();
    if (name === 'ts') ts = value;
    if (name === 'h1') hashes.push(value);
  }
  const seconds = Number(ts);
  if (!Number.isFinite(seconds) || hashes.length === 0) return false;
  if (Math.abs(nowMs / 1000 - seconds) > toleranceSeconds) return false;
  const expected = await hmacHex(secret, `${ts}:${rawBody}`);
  return hashes.some((h) => sameString(h, expected));
}

/**
 * The seal on a restaurant's checkout. The page (server side) seals the restaurant's id; the webhook accepts a
 * payment for that restaurant only when the seal matches. Without it, anyone could open a checkout with another
 * restaurant's id, pay, cancel, and so switch that restaurant's plan off.
 */
export const orgSeal = (orgId: string, secret: string): Promise<string> =>
  hmacHex(secret, `org:${orgId}`);

export async function orgSealIsValid(
  orgId: string,
  seal: string,
  secret: string,
): Promise<boolean> {
  if (!secret || !seal) return false;
  return sameString(await orgSeal(orgId, secret), seal);
}

/** `PADDLE_PRICES`: a JSON object from each Paddle price id to the plan it buys, e.g. {"pri_x":"starter"}. */
export function parsePriceMap(json: string | undefined): Map<string, PaidPlan> {
  if (!json) return new Map();
  try {
    const parsed = z.record(z.string(), z.enum(['starter', 'growth'])).safeParse(JSON.parse(json));
    return parsed.success ? new Map(Object.entries(parsed.data)) : new Map();
  } catch {
    return new Map();
  }
}

/**
 * Every Paddle price we sell, from the settings: `PADDLE_PRICE_STARTER` and `PADDLE_PRICE_PRO` (the monthly
 * prices the Subscribe buttons open) plus the optional `PADDLE_PRICES` for extras such as yearly prices.
 */
export function priceMapFromEnv(env: Record<string, string | undefined>): Map<string, PaidPlan> {
  const map = parsePriceMap(env.PADDLE_PRICES);
  if (env.PADDLE_PRICE_STARTER) map.set(env.PADDLE_PRICE_STARTER, 'starter');
  if (env.PADDLE_PRICE_PRO) map.set(env.PADDLE_PRICE_PRO, 'growth');
  return map;
}

/** Paddle's subscription status in ours; a paused subscription pays for nothing, so it counts as cancelled. */
export function statusFromPaddle(status: string): SubStatus | null {
  switch (status) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
      return 'past_due';
    case 'canceled':
    case 'paused':
      return 'canceled';
    default:
      return null;
  }
}

const SubscriptionData = z.object({
  id: z.string(),
  status: z.string(),
  custom_data: z.record(z.string(), z.unknown()).nullish(),
  items: z
    .array(
      z.object({
        price: z.object({ id: z.string() }).nullish(),
        price_id: z.string().nullish(),
      }),
    )
    .default([]),
  current_billing_period: z.object({ ends_at: z.string() }).nullish(),
});

export const PaddleEvent = z.object({
  event_id: z.string(),
  event_type: z.string(),
  occurred_at: z.string().optional(),
  data: z.unknown(),
});

export type SubscriptionChange = {
  orgId: string;
  seal: string;
  plan: PaidPlan;
  status: SubStatus;
  /** The last paid day (YYYY-MM-DD, UTC); the day it ended when cancelled. */
  periodEnd: string | null;
  ref: string;
};

export type Interpreted =
  | { kind: 'change'; change: SubscriptionChange }
  | { kind: 'ignored'; reason: string };

const ORG_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What a `subscription.*` message asks us to do. Other message types (transactions, customers, ...) are ignored:
 * the subscription's own messages carry everything needed, and ignoring the rest keeps one source of truth.
 */
export function interpretEvent(
  event: z.infer<typeof PaddleEvent>,
  prices: Map<string, PaidPlan>,
  occurredFallback: string,
): Interpreted {
  if (!event.event_type.startsWith('subscription.')) {
    return { kind: 'ignored', reason: 'not a subscription message' };
  }
  const parsed = SubscriptionData.safeParse(event.data);
  if (!parsed.success) return { kind: 'ignored', reason: 'unreadable subscription' };
  const sub = parsed.data;
  const status = statusFromPaddle(sub.status);
  if (!status) return { kind: 'ignored', reason: 'unknown status' };
  const orgId = sub.custom_data?.org_id;
  const seal = sub.custom_data?.seal;
  if (typeof orgId !== 'string' || !ORG_ID.test(orgId) || typeof seal !== 'string') {
    return { kind: 'ignored', reason: 'no restaurant on this subscription' };
  }
  let plan: PaidPlan | undefined;
  for (const item of sub.items) {
    const id = item.price?.id ?? item.price_id;
    plan = id ? prices.get(id) : undefined;
    if (plan) break;
  }
  if (!plan) return { kind: 'ignored', reason: 'price is not one of our plans' };
  const ends = sub.current_billing_period?.ends_at;
  const periodEnd =
    status === 'canceled'
      ? (event.occurred_at ?? occurredFallback).slice(0, 10)
      : ends
        ? ends.slice(0, 10)
        : null;
  return {
    kind: 'change',
    change: { orgId, seal, plan, status, periodEnd, ref: `${event.event_id}/${sub.id}` },
  };
}
