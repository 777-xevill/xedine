import { NextResponse, type NextRequest } from 'next/server';
import { createServiceRoleClient } from '@/lib/db/service-role';
import { now } from '@/lib/time/clock';
import {
  interpretEvent,
  orgSealIsValid,
  PaddleEvent,
  priceMapFromEnv,
  verifyPaddleSignature,
} from '@/modules/billing/paddle';

/**
 * Paddle's messages about a subscription land here (ADR 0068). A card payment switches the restaurant's plan on
 * in seconds, a renewal keeps it on, and a missed payment or a cancellation turns it off, with nobody doing
 * anything by hand. The signature proves the message is Paddle's; the seal proves which restaurant paid.
 *
 * Answers: 200 when handled or safely ignored (Paddle stops retrying), 400 for a message that is not Paddle's,
 * 500 when the database failed (Paddle retries, and the SQL function is safe to repeat).
 */
export async function POST(request: NextRequest) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET ?? '';
  const rawBody = await request.text();
  const genuine = await verifyPaddleSignature(
    rawBody,
    request.headers.get('paddle-signature'),
    secret,
    now().getTime(),
  );
  if (!genuine) return NextResponse.json({ error: 'bad signature' }, { status: 400 });

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'bad body' }, { status: 400 });
  }
  const event = PaddleEvent.safeParse(json);
  if (!event.success) return NextResponse.json({ ok: true, ignored: 'unreadable' });

  const result = interpretEvent(
    event.data,
    priceMapFromEnv(process.env),
    now().toISOString(),
  );
  if (result.kind === 'ignored') return NextResponse.json({ ok: true, ignored: result.reason });

  const { change } = result;
  if (!(await orgSealIsValid(change.orgId, change.seal, secret))) {
    console.error('paddle: seal does not match', change.ref);
    return NextResponse.json({ ok: true, ignored: 'seal does not match' });
  }
  const { data, error } = await createServiceRoleClient().rpc('paddle_set_subscription', {
    p_org: change.orgId,
    p_plan: change.plan,
    p_status: change.status,
    p_period_end: change.periodEnd ?? undefined,
    p_ref: change.ref,
  });
  if (error) {
    console.error('paddle: could not set the subscription', error.code);
    return NextResponse.json({ error: 'database' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, result: data });
}
