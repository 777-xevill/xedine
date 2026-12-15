import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  interpretEvent,
  orgSeal,
  orgSealIsValid,
  PaddleEvent,
  parsePriceMap,
  priceMapFromEnv,
  statusFromPaddle,
  verifyPaddleSignature,
} from './paddle';

const SECRET = 'pdl_ntfset_test_secret_value';
const ORG = '3f2b8f0e-6c1a-4b53-9d0e-1a2b3c4d5e6f';
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
const sign = (body: string, ts: number) =>
  `ts=${ts};h1=${createHmac('sha256', SECRET).update(`${ts}:${body}`).digest('hex')}`;

describe('verifyPaddleSignature', () => {
  const body = '{"event_id":"evt_1"}';
  const ts = Math.floor(NOW / 1000);

  it('accepts a message signed with the secret, and refuses a changed body', async () => {
    expect(await verifyPaddleSignature(body, sign(body, ts), SECRET, NOW)).toBe(true);
    expect(await verifyPaddleSignature(`${body} `, sign(body, ts), SECRET, NOW)).toBe(false);
  });

  it('refuses a wrong secret, a missing header and an empty secret', async () => {
    expect(await verifyPaddleSignature(body, sign(body, ts), 'other', NOW)).toBe(false);
    expect(await verifyPaddleSignature(body, null, SECRET, NOW)).toBe(false);
    expect(await verifyPaddleSignature(body, 'garbage', SECRET, NOW)).toBe(false);
    expect(await verifyPaddleSignature(body, sign(body, ts), '', NOW)).toBe(false);
  });

  it('refuses a message more than five minutes old or from the future (no replays)', async () => {
    expect(await verifyPaddleSignature(body, sign(body, ts - 301), SECRET, NOW)).toBe(false);
    expect(await verifyPaddleSignature(body, sign(body, ts + 301), SECRET, NOW)).toBe(false);
    expect(await verifyPaddleSignature(body, sign(body, ts - 299), SECRET, NOW)).toBe(true);
  });

  it('accepts when any one of several signatures matches', async () => {
    const good = sign(body, ts).split(';h1=')[1];
    expect(await verifyPaddleSignature(body, `ts=${ts};h1=bad;h1=${good}`, SECRET, NOW)).toBe(true);
  });
});

describe('the restaurant seal', () => {
  it('matches only its own restaurant and secret', async () => {
    const seal = await orgSeal(ORG, SECRET);
    expect(await orgSealIsValid(ORG, seal, SECRET)).toBe(true);
    expect(await orgSealIsValid('11111111-1111-4111-8111-111111111111', seal, SECRET)).toBe(false);
    expect(await orgSealIsValid(ORG, seal, 'other')).toBe(false);
    expect(await orgSealIsValid(ORG, '', SECRET)).toBe(false);
  });
});

describe('parsePriceMap', () => {
  it('reads price ids to plans, and gives nothing for missing or bad settings', () => {
    expect(parsePriceMap('{"pri_a":"starter","pri_b":"growth"}').get('pri_b')).toBe('growth');
    expect(parsePriceMap(undefined).size).toBe(0);
    expect(parsePriceMap('not json').size).toBe(0);
    // Partner is never bought by card.
    expect(parsePriceMap('{"pri_c":"chain"}').size).toBe(0);
  });
});

describe('priceMapFromEnv', () => {
  it('joins the two monthly prices with the optional list, and is empty when nothing is set', () => {
    const map = priceMapFromEnv({
      PADDLE_PRICE_STARTER: 'pri_s',
      PADDLE_PRICE_PRO: 'pri_p',
      PADDLE_PRICES: '{"pri_py":"growth"}',
    });
    expect([map.get('pri_s'), map.get('pri_p'), map.get('pri_py')]).toEqual([
      'starter',
      'growth',
      'growth',
    ]);
    expect(priceMapFromEnv({}).size).toBe(0);
  });
});

describe('statusFromPaddle', () => {
  it('maps Paddle’s statuses; a paused subscription counts as cancelled', () => {
    expect(statusFromPaddle('active')).toBe('active');
    expect(statusFromPaddle('past_due')).toBe('past_due');
    expect(statusFromPaddle('paused')).toBe('canceled');
    expect(statusFromPaddle('canceled')).toBe('canceled');
    expect(statusFromPaddle('weird')).toBeNull();
  });
});

describe('interpretEvent', () => {
  const prices = parsePriceMap('{"pri_starter":"starter","pri_pro":"growth"}');
  const make = (type: string, data: Record<string, unknown>) =>
    PaddleEvent.parse({
      event_id: 'evt_1',
      event_type: type,
      occurred_at: '2026-12-16T10:00:00Z',
      data: { id: 'sub_1', items: [{ price: { id: 'pri_pro' } }], ...data },
    });
  const custom = { org_id: ORG, seal: 'abc' };

  it('a paid subscription becomes an active plan until the end of the paid period', () => {
    const r = interpretEvent(
      make('subscription.activated', {
        status: 'active',
        custom_data: custom,
        current_billing_period: { ends_at: '2027-01-16T10:00:00Z' },
      }),
      prices,
      'x',
    );
    expect(r).toEqual({
      kind: 'change',
      change: {
        orgId: ORG,
        seal: 'abc',
        plan: 'growth',
        status: 'active',
        periodEnd: '2027-01-16',
        ref: 'evt_1/sub_1',
      },
    });
  });

  it('a cancellation ends on the day it happened', () => {
    const r = interpretEvent(
      make('subscription.canceled', { status: 'canceled', custom_data: custom }),
      prices,
      'x',
    );
    expect(r.kind === 'change' && [r.change.status, r.change.periodEnd]).toEqual([
      'canceled',
      '2026-12-16',
    ]);
  });

  it('ignores what it cannot place: other messages, no restaurant, a price that is not ours', () => {
    const reason = (r: ReturnType<typeof interpretEvent>) => (r.kind === 'ignored' ? r.reason : '');
    expect(
      reason(interpretEvent(make('transaction.completed', { status: 'completed' }), prices, 'x')),
    ).toMatch(/not a subscription/);
    expect(
      reason(interpretEvent(make('subscription.created', { status: 'active' }), prices, 'x')),
    ).toMatch(/no restaurant/);
    expect(
      reason(
        interpretEvent(
          make('subscription.created', {
            status: 'active',
            custom_data: { org_id: 'not-a-uuid', seal: 'x' },
          }),
          prices,
          'x',
        ),
      ),
    ).toMatch(/no restaurant/);
    expect(
      reason(
        interpretEvent(
          make('subscription.created', {
            status: 'active',
            custom_data: custom,
            items: [{ price: { id: 'pri_other' } }],
          }),
          prices,
          'x',
        ),
      ),
    ).toMatch(/not one of our plans/);
  });
});
