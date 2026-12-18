import { describe, expect, it } from 'vitest';
import {
  interpretPolarEvent,
  productEnvName,
  productMapFromEnv,
  statusFromPolar,
  verifyPolarSignature,
} from './polar';

const NOW = 1_800_000_000_000;
const TS = String(NOW / 1000);
const BODY = '{"type":"subscription.active"}';
const ORG = '11111111-2222-4333-8444-555555555555';
const KEY = 'a-test-key-of-enough-length-12345';
const SECRET = `whsec_${btoa(KEY)}`;

async function sign(key: string, message: string): Promise<string> {
  const k = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(message));
  return `v1,${btoa(String.fromCharCode(...new Uint8Array(mac)))}`;
}

const headers = (signature: string, timestamp = TS) => ({ id: 'msg_1', timestamp, signature });

describe('Polar signature', () => {
  it('accepts both ways Polar has read a secret', async () => {
    const message = `msg_1.${TS}.${BODY}`;
    for (const key of [KEY, SECRET]) {
      const sig = await sign(key, message);
      expect(await verifyPolarSignature(BODY, headers(`v1,nope ${sig}`), SECRET, NOW)).toBe(true);
    }
  });

  it('refuses a wrong key, a changed body, an old message and missing parts', async () => {
    const sig = await sign(KEY, `msg_1.${TS}.${BODY}`);
    expect(await verifyPolarSignature(BODY, headers(sig), 'whsec_other', NOW)).toBe(false);
    expect(await verifyPolarSignature(`${BODY} `, headers(sig), SECRET, NOW)).toBe(false);
    expect(await verifyPolarSignature(BODY, headers(sig), SECRET, NOW + 301_000)).toBe(false);
    expect(await verifyPolarSignature(BODY, headers(sig), '', NOW)).toBe(false);
    expect(await verifyPolarSignature(BODY, { ...headers(sig), id: null }, SECRET, NOW)).toBe(
      false,
    );
  });
});

describe('Polar products', () => {
  it('maps monthly and yearly products to their plan', () => {
    const map = productMapFromEnv({
      POLAR_PRODUCT_STARTER: 's',
      POLAR_PRODUCT_PRO: 'p',
      POLAR_PRODUCT_STARTER_YEARLY: 'sy',
      POLAR_PRODUCT_PRO_YEARLY: 'py',
    });
    expect([...map.entries()]).toEqual([
      ['s', 'starter'],
      ['p', 'growth'],
      ['sy', 'starter'],
      ['py', 'growth'],
    ]);
    expect(productEnvName('pro', 'yearly')).toBe('POLAR_PRODUCT_PRO_YEARLY');
    expect(productEnvName('starter', 'monthly')).toBe('POLAR_PRODUCT_STARTER');
  });
});

describe('Polar subscription messages', () => {
  const products = productMapFromEnv({ POLAR_PRODUCT_STARTER: 'p1', POLAR_PRODUCT_PRO: 'p2' });
  const read = (data: Record<string, unknown>, type = 'subscription.updated') =>
    interpretPolarEvent(
      { type, timestamp: '2027-03-05T10:00:00Z', data },
      products,
      'msg_1',
      '2027-03-06T00:00:00Z',
    );
  const sub = {
    id: 'sub_1',
    status: 'active',
    product_id: 'p2',
    current_period_end: '2027-04-05T10:00:00Z',
    metadata: { org_id: ORG, seal: 'abc' },
  };

  it('reads the plan, the status and the paid-until day', () => {
    expect(read(sub)).toEqual({
      kind: 'change',
      change: {
        orgId: ORG,
        seal: 'abc',
        plan: 'growth',
        status: 'active',
        periodEnd: '2027-04-05',
        ref: 'msg_1/sub_1',
      },
    });
  });

  it('keeps a plan on when cancelled for the period end, and ends it when Polar ends it', () => {
    const asked = read({ ...sub, cancel_at_period_end: true }, 'subscription.canceled');
    expect(asked.kind === 'change' && asked.change.status).toBe('active');
    const ended = read({ ...sub, status: 'canceled' }, 'subscription.revoked');
    expect(ended.kind === 'change' && [ended.change.status, ended.change.periodEnd]).toEqual([
      'canceled',
      '2027-03-05',
    ]);
  });

  it('ignores what is not ours to act on', () => {
    expect(read(sub, 'order.paid').kind).toBe('ignored');
    expect(read({ ...sub, product_id: 'other' }).kind).toBe('ignored');
    expect(read({ ...sub, status: 'incomplete' }).kind).toBe('ignored');
    expect(read({ ...sub, metadata: {} }).kind).toBe('ignored');
    expect(statusFromPolar('unpaid')).toBe('past_due');
  });
});
