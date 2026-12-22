'use server';

import { cookies } from 'next/headers';
import { z } from 'zod';
import { APP_COOKIE, isAppCookie } from '@/lib/android-app';
import { createClient } from '@/lib/db/supabase-server';
import { publicEnv } from '@/lib/env';
import { getOrgContext } from '@/modules/tenancy/context';
import { creemIsReady, creemProductEnvName } from './creem';
import { createCreemCheckout, createCreemPortal } from './creem-api';
import { orgSeal } from './paddle';
import { productEnvName, type Billing } from './polar';
import { createPolarCheckout, createPolarPortal } from './polar-api';

/**
 * The Billing page's card buttons: Creem when it is set up (ADR 0074), otherwise Polar (ADR 0071). Both check
 * who is asking on the server: the restaurant comes from the signed-in person's own membership, never from an id
 * the browser sends. Neither writes anything here; only the partner's signed message changes a plan.
 */
export type CheckoutResult = { url: string } | { error: 'failed' };

const SLUG = z.string().regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/);

async function payingContext(orgSlug: string) {
  const ctx = await getOrgContext(SLUG.parse(orgSlug));
  const mayPay = ctx.roles.includes('owner') || ctx.roles.includes('accountant');
  // Google Play does not allow a payment outside Play inside the app (ADR 0065).
  const inApp = isAppCookie((await cookies()).get(APP_COOKIE)?.value);
  return mayPay && !inApp ? ctx : null;
}

const billingUrl = (orgSlug: string) => `${publicEnv().NEXT_PUBLIC_SITE_URL}/${orgSlug}/billing`;

export async function startCheckoutAction(
  orgSlug: string,
  plan: 'starter' | 'pro',
  billing: Billing = 'monthly',
): Promise<CheckoutResult> {
  const ctx = await payingContext(orgSlug);
  if (!ctx) return { error: 'failed' };
  const period: Billing = billing === 'yearly' ? 'yearly' : 'monthly';
  const useCreem = creemIsReady(process.env);
  const productId = process.env[(useCreem ? creemProductEnvName : productEnvName)(plan, period)];
  const sealSecret = useCreem ? process.env.CREEM_SEAL_SECRET : process.env.POLAR_SEAL_SECRET;
  if (!productId || !sealSecret) return { error: 'failed' };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const args = {
    productId,
    orgId: ctx.org.id,
    seal: await orgSeal(ctx.org.id, sealSecret),
    email: data.user?.email || undefined,
    successUrl: `${billingUrl(orgSlug)}?paid=1`,
  };
  try {
    return {
      url: useCreem
        ? await createCreemCheckout({ ...args, requestId: crypto.randomUUID() })
        : await createPolarCheckout(args),
    };
  } catch (e) {
    console.error(
      useCreem ? 'creem: checkout failed' : 'polar: checkout failed',
      e instanceof Error ? e.message : 'unknown',
    );
    return { error: 'failed' };
  }
}

export async function openPortalAction(orgSlug: string): Promise<CheckoutResult> {
  const ctx = await payingContext(orgSlug);
  if (!ctx) return { error: 'failed' };
  // The portal of whichever partner took the restaurant's latest card payment (each one is audited).
  const supabase = await createClient();
  const { data: last } = await supabase
    .from('audit_log')
    .select('action, after')
    .eq('org_id', ctx.org.id)
    .in('action', ['subscription.creem', 'subscription.polar'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  try {
    if (last?.action === 'subscription.creem') {
      const after = last.after as { customer?: unknown } | null;
      const customer = typeof after?.customer === 'string' ? after.customer : '';
      if (!customer) return { error: 'failed' };
      return { url: await createCreemPortal(customer) };
    }
    return { url: await createPolarPortal(ctx.org.id, billingUrl(orgSlug)) };
  } catch (e) {
    console.error('billing: portal failed', e instanceof Error ? e.message : 'unknown');
    return { error: 'failed' };
  }
}
