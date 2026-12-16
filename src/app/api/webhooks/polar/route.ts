import { NextResponse, type NextRequest } from 'next/server';
import { createServiceRoleClient } from '@/lib/db/service-role';
import { now } from '@/lib/time/clock';
import { orgSealIsValid } from '@/modules/billing/paddle';
import {
  interpretPolarEvent,
  PolarEvent,
  productMapFromEnv,
  verifyPolarSignature,
} from '@/modules/billing/polar';

/**
 * Polar's messages about a subscription land here (ADR 0071): a card payment switches the restaurant's plan on,
 * a missed payment or the end of a cancelled plan switches it off. The signature proves the message is Polar's;
 * the seal proves which restaurant paid.
 *
 * Answers: 202 when handled or safely ignored, 400 for a message that is not Polar's, 500 when the database
 * failed (Polar retries, and the SQL function is safe to repeat). Polar switches an endpoint off after ten
 * failures in a row, so anything merely unwanted is accepted.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const messageId = request.headers.get('webhook-id');
  const genuine = await verifyPolarSignature(
    rawBody,
    {
      id: messageId,
      timestamp: request.headers.get('webhook-timestamp'),
      signature: request.headers.get('webhook-signature'),
    },
    process.env.POLAR_WEBHOOK_SECRET ?? '',
    now().getTime(),
  );
  if (!genuine) return NextResponse.json({ error: 'bad signature' }, { status: 400 });

  const accept = (body: Record<string, unknown>) => NextResponse.json(body, { status: 202 });
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'bad body' }, { status: 400 });
  }
  const event = PolarEvent.safeParse(json);
  if (!event.success) return accept({ ok: true, ignored: 'unreadable' });

  const result = interpretPolarEvent(
    event.data,
    productMapFromEnv(process.env),
    messageId ?? '',
    now().toISOString(),
  );
  if (result.kind === 'ignored') return accept({ ok: true, ignored: result.reason });

  const { change } = result;
  if (!(await orgSealIsValid(change.orgId, change.seal, process.env.POLAR_SEAL_SECRET ?? ''))) {
    console.error('polar: seal does not match', change.ref);
    return accept({ ok: true, ignored: 'seal does not match' });
  }
  const { data, error } = await createServiceRoleClient().rpc('polar_set_subscription', {
    p_org: change.orgId,
    p_plan: change.plan,
    p_status: change.status,
    p_period_end: change.periodEnd ?? undefined,
    p_ref: change.ref,
  });
  if (error) {
    console.error('polar: could not set the subscription', error.code);
    return NextResponse.json({ error: 'database' }, { status: 500 });
  }
  return accept({ ok: true, result: data });
}
