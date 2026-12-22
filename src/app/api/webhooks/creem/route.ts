import { NextResponse, type NextRequest } from 'next/server';
import { createServiceRoleClient } from '@/lib/db/service-role';
import { now } from '@/lib/time/clock';
import {
  CreemEvent,
  creemProductMap,
  interpretCreemEvent,
  verifyCreemSignature,
} from '@/modules/billing/creem';
import { orgSealIsValid } from '@/modules/billing/paddle';

/**
 * Creem's messages about a subscription land here (ADR 0074): a card payment switches the restaurant's plan on,
 * a missed payment or the end of a cancelled plan switches it off. The signature proves the message is Creem's;
 * the seal proves which restaurant paid.
 *
 * Answers: 202 when handled or safely ignored, 400 for a message that is not Creem's, 500 when the database
 * failed (Creem retries, and the SQL function is safe to repeat).
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const genuine = await verifyCreemSignature(
    rawBody,
    request.headers.get('creem-signature'),
    process.env.CREEM_WEBHOOK_SECRET ?? '',
  );
  if (!genuine) return NextResponse.json({ error: 'bad signature' }, { status: 400 });

  const accept = (body: Record<string, unknown>) => NextResponse.json(body, { status: 202 });
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'bad body' }, { status: 400 });
  }
  const event = CreemEvent.safeParse(json);
  if (!event.success) return accept({ ok: true, ignored: 'unreadable' });

  const result = interpretCreemEvent(event.data, creemProductMap(process.env), now().toISOString());
  if (result.kind === 'ignored') return accept({ ok: true, ignored: result.reason });

  const { change, customerId } = result;
  if (!(await orgSealIsValid(change.orgId, change.seal, process.env.CREEM_SEAL_SECRET ?? ''))) {
    console.error('creem: seal does not match', change.ref);
    return accept({ ok: true, ignored: 'seal does not match' });
  }
  const { data, error } = await createServiceRoleClient().rpc('creem_set_subscription', {
    p_org: change.orgId,
    p_plan: change.plan,
    p_status: change.status,
    p_period_end: change.periodEnd ?? undefined,
    p_ref: change.ref,
    p_customer: customerId ?? undefined,
  });
  if (error) {
    console.error('creem: could not set the subscription', error.code);
    return NextResponse.json({ error: 'database' }, { status: 500 });
  }
  return accept({ ok: true, result: data });
}
