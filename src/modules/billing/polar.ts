import { z } from 'zod';
import type { PaidPlan, SubStatus, SubscriptionChange, Interpreted } from './paddle';

/**
 * Polar, the card checkout (ADR 0071). Polar sells Xedine's Starter and Pro plans, then tells
 * `/api/webhooks/polar` when someone has paid, renewed, fallen behind or cancelled. Nothing here touches the
 * database or the clock: the caller passes the time in, so every rule below is tested.
 */

const encoder = new TextEncoder();

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * The two keys a Polar secret can mean. New secrets follow Standard Webhooks (base64 after `whsec_`); older
 * ones used the whole secret as text. Both come from the secret itself, so accepting either is safe.
 */
function keysOf(secret: string): Uint8Array<ArrayBuffer>[] {
  const keys = [new Uint8Array(encoder.encode(secret))];
  try {
    const raw = atob(secret.replace(/^[a-z_]*whs(ec)?_/, ''));
    keys.push(Uint8Array.from(raw, (c) => c.charCodeAt(0)));
  } catch {
    // not base64: only the text form applies
  }
  return keys;
}

async function hmacBase64(key: Uint8Array<ArrayBuffer>, message: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, encoder.encode(message)));
  return btoa(String.fromCharCode(...mac));
}

/**
 * Is this message really from Polar? `webhook-signature` holds one or more `v1,<base64>` entries, each an
 * HMAC-SHA256 of `<id>.<timestamp>.<raw body>`. A message more than five minutes old or early is refused.
 */
export async function verifyPolarSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  nowMs: number,
  toleranceSeconds = 300,
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !secret) return false;
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || Math.abs(nowMs / 1000 - seconds) > toleranceSeconds)
    return false;
  const given = signature
    .split(' ')
    .filter((s) => s.startsWith('v1,'))
    .map((s) => s.slice(3));
  for (const key of keysOf(secret)) {
    const expected = await hmacBase64(key, `${id}.${timestamp}.${rawBody}`);
    if (given.some((g) => sameString(g, expected))) return true;
  }
  return false;
}

export type Billing = 'monthly' | 'yearly';

/** The env name of the Polar product a plan is sold as, paid monthly or yearly (25% off). */
export function productEnvName(plan: 'starter' | 'pro', billing: Billing): string {
  return `POLAR_PRODUCT_${plan.toUpperCase()}${billing === 'yearly' ? '_YEARLY' : ''}`;
}

/** The Polar products the plans are sold as: `POLAR_PRODUCT_STARTER`, `POLAR_PRODUCT_PRO` and their `_YEARLY`. */
export function productMapFromEnv(env: Record<string, string | undefined>): Map<string, PaidPlan> {
  const map = new Map<string, PaidPlan>();
  for (const billing of ['monthly', 'yearly'] as const) {
    const starter = env[productEnvName('starter', billing)];
    const pro = env[productEnvName('pro', billing)];
    if (starter) map.set(starter, 'starter');
    if (pro) map.set(pro, 'growth');
  }
  return map;
}

/** Polar's subscription status in ours. A cancellation "at period end" stays `active` until it ends. */
export function statusFromPolar(status: string): SubStatus | null {
  switch (status) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
    case 'unpaid':
      return 'past_due';
    case 'canceled':
    case 'paused':
      return 'canceled';
    default:
      return null;
  }
}

export const PolarEvent = z.object({
  type: z.string(),
  timestamp: z.string().optional(),
  data: z.unknown(),
});

const SubscriptionData = z.object({
  id: z.string(),
  status: z.string(),
  product_id: z.string(),
  current_period_end: z.string().nullish(),
  metadata: z.record(z.string(), z.unknown()).nullish(),
});

const ORG_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a `subscription.*` message asks us to do; the subscription's own status decides, not the event name. */
export function interpretPolarEvent(
  event: z.infer<typeof PolarEvent>,
  products: Map<string, PaidPlan>,
  messageId: string,
  occurredFallback: string,
): Interpreted {
  if (!event.type.startsWith('subscription.'))
    return { kind: 'ignored', reason: 'not a subscription message' };
  const parsed = SubscriptionData.safeParse(event.data);
  if (!parsed.success) return { kind: 'ignored', reason: 'unreadable subscription' };
  const sub = parsed.data;
  const status = statusFromPolar(sub.status);
  if (!status) return { kind: 'ignored', reason: 'unknown status' };
  const orgId = sub.metadata?.org_id;
  const seal = sub.metadata?.seal;
  if (typeof orgId !== 'string' || !ORG_ID.test(orgId) || typeof seal !== 'string')
    return { kind: 'ignored', reason: 'no restaurant on this subscription' };
  const plan = products.get(sub.product_id);
  if (!plan) return { kind: 'ignored', reason: 'product is not one of our plans' };
  const periodEnd =
    status === 'canceled'
      ? (event.timestamp ?? occurredFallback).slice(0, 10)
      : (sub.current_period_end?.slice(0, 10) ?? null);
  const change: SubscriptionChange = {
    orgId,
    seal,
    plan,
    status,
    periodEnd,
    ref: `${messageId}/${sub.id}`,
  };
  return { kind: 'change', change };
}
