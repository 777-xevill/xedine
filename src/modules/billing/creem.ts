import { z } from 'zod';
import type { PaidPlan, SubStatus, SubscriptionChange } from './paddle';

/**
 * Creem, the card checkout that can pay Xedine out in USDC (ADR 0074). Creem sells the Starter and Pro plans
 * (cards, Apple Pay, Google Pay), then tells `/api/webhooks/creem` when someone has paid, renewed, fallen behind
 * or cancelled. Nothing here touches the database or the clock: every rule below is tested.
 */

const encoder = new TextEncoder();

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Is this message really from Creem? `creem-signature` is the hex HMAC-SHA256 of the raw body. */
export async function verifyCreemSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): Promise<boolean> {
  if (!signature || !secret) return false;
  return sameString(signature.trim().toLowerCase(), await hmacHex(secret, rawBody));
}

export type Billing = 'monthly' | 'yearly';

/** The env name of the Creem product a plan is sold as, paid monthly or yearly. */
export function creemProductEnvName(plan: 'starter' | 'pro', billing: Billing): string {
  return `CREEM_PRODUCT_${plan.toUpperCase()}${billing === 'yearly' ? '_YEARLY' : ''}`;
}

/** The Creem products the plans are sold as: `CREEM_PRODUCT_STARTER`, `CREEM_PRODUCT_PRO` and their `_YEARLY`. */
export function creemProductMap(env: Record<string, string | undefined>): Map<string, PaidPlan> {
  const map = new Map<string, PaidPlan>();
  for (const billing of ['monthly', 'yearly'] as const) {
    const starter = env[creemProductEnvName('starter', billing)];
    const pro = env[creemProductEnvName('pro', billing)];
    if (starter) map.set(starter, 'starter');
    if (pro) map.set(pro, 'growth');
  }
  return map;
}

/** With these five set, the Billing page sells through Creem instead of Polar. */
export function creemIsReady(env: Record<string, string | undefined>): boolean {
  return Boolean(
    env.CREEM_API_KEY &&
    env.CREEM_WEBHOOK_SECRET &&
    env.CREEM_SEAL_SECRET &&
    env.CREEM_PRODUCT_STARTER &&
    env.CREEM_PRODUCT_PRO,
  );
}

/** Creem's subscription status in ours. A cancellation scheduled for the period end stays on until then. */
export function statusFromCreem(status: string): SubStatus | null {
  switch (status) {
    case 'active':
    case 'scheduled_cancel':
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

export const CreemEvent = z.object({
  id: z.string(),
  eventType: z.string(),
  created_at: z.union([z.number(), z.string()]).optional(),
  object: z.unknown(),
});

const Ref = z.union([z.string(), z.object({ id: z.string() })]);
const idOf = (r: z.infer<typeof Ref> | null | undefined) =>
  r == null ? undefined : typeof r === 'string' ? r : r.id;

const Metadata = z.record(z.string(), z.unknown()).nullish();

const Subscription = z.object({
  id: z.string(),
  status: z.string(),
  product: Ref.nullish(),
  customer: Ref.nullish(),
  current_period_end_date: z.string().nullish(),
  metadata: Metadata,
});

const Checkout = z.object({
  product: Ref.nullish(),
  customer: Ref.nullish(),
  metadata: Metadata,
  subscription: Subscription.nullish(),
});

const ORG_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type CreemInterpreted =
  | { kind: 'change'; change: SubscriptionChange; customerId: string | null }
  | { kind: 'ignored'; reason: string };

function eventDay(created: number | string | undefined, fallback: string): string {
  if (typeof created === 'number' && Number.isFinite(created)) {
    // Creem sends milliseconds; a value in seconds is read as such.
    const ms = created < 1e12 ? created * 1000 : created;
    return new Date(ms).toISOString().slice(0, 10);
  }
  if (typeof created === 'string' && /^\d{4}-\d{2}-\d{2}/.test(created))
    return created.slice(0, 10);
  return fallback.slice(0, 10);
}

/**
 * What a Creem message asks us to do. `checkout.completed` and `subscription.*` carry the subscription; its own
 * status decides, not the event name. The restaurant and its seal ride in the metadata set at checkout; a message
 * without them (Creem leaves it off some `subscription.active` messages) is skipped, as `subscription.paid`
 * follows with it.
 */
export function interpretCreemEvent(
  event: z.infer<typeof CreemEvent>,
  products: Map<string, PaidPlan>,
  occurredFallback: string,
): CreemInterpreted {
  let sub: z.infer<typeof Subscription>;
  let metadata: Record<string, unknown> | null | undefined;
  let productId: string | undefined;
  let customerId: string | undefined;
  if (event.eventType === 'checkout.completed') {
    const parsed = Checkout.safeParse(event.object);
    if (!parsed.success || !parsed.data.subscription)
      return { kind: 'ignored', reason: 'not a subscription checkout' };
    sub = parsed.data.subscription;
    metadata = sub.metadata ?? parsed.data.metadata;
    productId = idOf(sub.product) ?? idOf(parsed.data.product);
    customerId = idOf(sub.customer) ?? idOf(parsed.data.customer);
  } else if (event.eventType.startsWith('subscription.')) {
    const parsed = Subscription.safeParse(event.object);
    if (!parsed.success) return { kind: 'ignored', reason: 'unreadable subscription' };
    sub = parsed.data;
    metadata = sub.metadata;
    productId = idOf(sub.product);
    customerId = idOf(sub.customer);
  } else {
    return { kind: 'ignored', reason: 'not a subscription message' };
  }
  const status = statusFromCreem(sub.status);
  if (!status) return { kind: 'ignored', reason: 'unknown status' };
  const orgId = metadata?.org_id;
  const seal = metadata?.seal;
  if (typeof orgId !== 'string' || !ORG_ID.test(orgId) || typeof seal !== 'string')
    return { kind: 'ignored', reason: 'no restaurant on this subscription' };
  const plan = productId ? products.get(productId) : undefined;
  if (!plan) return { kind: 'ignored', reason: 'product is not one of our plans' };
  const periodEnd =
    status === 'canceled'
      ? eventDay(event.created_at, occurredFallback)
      : (sub.current_period_end_date?.slice(0, 10) ?? null);
  return {
    kind: 'change',
    change: { orgId, seal, plan, status, periodEnd, ref: `${event.id}/${sub.id}` },
    customerId: customerId ?? null,
  };
}
