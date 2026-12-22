import { describe, expect, it } from 'vitest';
import {
  creemIsReady,
  creemProductEnvName,
  creemProductMap,
  interpretCreemEvent,
  statusFromCreem,
  verifyCreemSignature,
} from './creem';

const ORG = '11111111-2222-4333-8444-555555555555';
const SECRET = 'whsec_creem_test_secret';
const FALLBACK = '2027-01-10T08:00:00.000Z';

async function sign(secret: string, body: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(body)));
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const products = creemProductMap({
  CREEM_PRODUCT_STARTER: 'prod_s',
  CREEM_PRODUCT_PRO: 'prod_p',
  CREEM_PRODUCT_PRO_YEARLY: 'prod_py',
});

const sub = (over: Record<string, unknown> = {}) => ({
  id: 'sub_1',
  object: 'subscription',
  status: 'active',
  product: { id: 'prod_p', name: 'Xedine Pro' },
  customer: { id: 'cust_1', email: 'a@b.c' },
  current_period_end_date: '2027-02-10T08:00:00.000Z',
  metadata: { org_id: ORG, seal: 'seal' },
  ...over,
});

describe('Creem signature', () => {
  it('accepts the hex HMAC of the raw body, in either case', async () => {
    const body = '{"eventType":"subscription.paid"}';
    const sig = await sign(SECRET, body);
    expect(await verifyCreemSignature(body, sig, SECRET)).toBe(true);
    expect(await verifyCreemSignature(body, sig.toUpperCase(), SECRET)).toBe(true);
  });

  it('refuses a wrong secret, a changed body and missing parts', async () => {
    const body = '{"eventType":"subscription.paid"}';
    const sig = await sign(SECRET, body);
    expect(await verifyCreemSignature(body, await sign('other', body), SECRET)).toBe(false);
    expect(await verifyCreemSignature(`${body} `, sig, SECRET)).toBe(false);
    expect(await verifyCreemSignature(body, null, SECRET)).toBe(false);
    expect(await verifyCreemSignature(body, sig, '')).toBe(false);
  });
});

describe('Creem settings', () => {
  it('names products per plan and billing, and needs all five settings', () => {
    expect(creemProductEnvName('starter', 'monthly')).toBe('CREEM_PRODUCT_STARTER');
    expect(creemProductEnvName('pro', 'yearly')).toBe('CREEM_PRODUCT_PRO_YEARLY');
    expect([...products]).toEqual([
      ['prod_s', 'starter'],
      ['prod_p', 'growth'],
      ['prod_py', 'growth'],
    ]);
    const all = {
      CREEM_API_KEY: 'k',
      CREEM_WEBHOOK_SECRET: 'w',
      CREEM_SEAL_SECRET: 's',
      CREEM_PRODUCT_STARTER: 'a',
      CREEM_PRODUCT_PRO: 'b',
    };
    expect(creemIsReady(all)).toBe(true);
    expect(creemIsReady({ ...all, CREEM_SEAL_SECRET: '' })).toBe(false);
    expect(creemIsReady({})).toBe(false);
  });

  it('maps every Creem status, keeping a scheduled cancel on until the end', () => {
    expect(statusFromCreem('active')).toBe('active');
    expect(statusFromCreem('scheduled_cancel')).toBe('active');
    expect(statusFromCreem('trialing')).toBe('trialing');
    expect(statusFromCreem('past_due')).toBe('past_due');
    expect(statusFromCreem('unpaid')).toBe('past_due');
    expect(statusFromCreem('canceled')).toBe('canceled');
    expect(statusFromCreem('paused')).toBe('canceled');
    expect(statusFromCreem('weird')).toBeNull();
  });
});

describe('Creem messages', () => {
  it('a paid subscription switches Pro on to the period end, with the customer kept', () => {
    const r = interpretCreemEvent(
      { id: 'evt_1', eventType: 'subscription.paid', created_at: 1_800_000_000_000, object: sub() },
      products,
      FALLBACK,
    );
    expect(r).toEqual({
      kind: 'change',
      change: {
        orgId: ORG,
        seal: 'seal',
        plan: 'growth',
        status: 'active',
        periodEnd: '2027-02-10',
        ref: 'evt_1/sub_1',
      },
      customerId: 'cust_1',
    });
  });

  it('checkout.completed reads the subscription, falling back to the checkout metadata and product', () => {
    const r = interpretCreemEvent(
      {
        id: 'evt_2',
        eventType: 'checkout.completed',
        object: {
          id: 'ch_1',
          product: { id: 'prod_s' },
          customer: { id: 'cust_2' },
          metadata: { org_id: ORG, seal: 'seal' },
          subscription: { id: 'sub_2', status: 'active', product: 'prod_s', metadata: null },
        },
      },
      products,
      FALLBACK,
    );
    expect(r.kind).toBe('change');
    if (r.kind === 'change') {
      expect(r.change.plan).toBe('starter');
      expect(r.change.periodEnd).toBeNull();
      expect(r.customerId).toBe('cust_2');
    }
  });

  it('a cancellation ends on the day of the message', () => {
    const r = interpretCreemEvent(
      {
        id: 'evt_3',
        eventType: 'subscription.canceled',
        created_at: Date.UTC(2027, 0, 5, 3),
        object: sub({ status: 'canceled' }),
      },
      products,
      FALLBACK,
    );
    expect(r.kind === 'change' && r.change).toMatchObject({
      status: 'canceled',
      periodEnd: '2027-01-05',
    });
  });

  it('ignores other messages, unknown products and subscriptions with no restaurant', () => {
    const ignored = (eventType: string, object: unknown) =>
      interpretCreemEvent({ id: 'e', eventType, object }, products, FALLBACK).kind;
    expect(ignored('refund.created', {})).toBe('ignored');
    expect(ignored('subscription.paid', sub({ product: { id: 'prod_other' } }))).toBe('ignored');
    expect(ignored('subscription.active', sub({ metadata: undefined }))).toBe('ignored');
    expect(ignored('subscription.paid', sub({ metadata: { org_id: 'x', seal: 's' } }))).toBe(
      'ignored',
    );
    expect(ignored('subscription.paid', { nope: true })).toBe('ignored');
    expect(ignored('checkout.completed', { id: 'ch', subscription: null })).toBe('ignored');
  });
});
