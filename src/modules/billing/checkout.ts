'use server';

import { cookies } from 'next/headers';
import { z } from 'zod';
import { APP_COOKIE, isAppCookie } from '@/lib/android-app';
import { createClient } from '@/lib/db/supabase-server';
import { publicEnv } from '@/lib/env';
import { getOrgContext } from '@/modules/tenancy/context';
import { orgSeal } from './paddle';
import { productEnvName, type Billing } from './polar';
import { createPolarCheckout, createPolarPortal } from './polar-api';

/**
 * The Billing page's two Polar buttons (ADR 0071). Both check who is asking on the server: the restaurant comes
 * from the signed-in person's own membership, never from an id the browser sends. Neither writes anything here;
 * only Polar's signed message changes a plan.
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
  const productId = process.env[productEnvName(plan, billing === 'yearly' ? 'yearly' : 'monthly')];
  const sealSecret = process.env.POLAR_SEAL_SECRET;
  if (!ctx || !productId || !sealSecret) return { error: 'failed' };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  try {
    return {
      url: await createPolarCheckout({
        productId,
        orgId: ctx.org.id,
        seal: await orgSeal(ctx.org.id, sealSecret),
        email: data.user?.email || undefined,
        successUrl: `${billingUrl(orgSlug)}?paid=1`,
      }),
    };
  } catch (e) {
    console.error('polar: checkout failed', e instanceof Error ? e.message : 'unknown');
    return { error: 'failed' };
  }
}

export async function openPortalAction(orgSlug: string): Promise<CheckoutResult> {
  const ctx = await payingContext(orgSlug);
  if (!ctx) return { error: 'failed' };
  try {
    return { url: await createPolarPortal(ctx.org.id, billingUrl(orgSlug)) };
  } catch (e) {
    console.error('polar: portal failed', e instanceof Error ? e.message : 'unknown');
    return { error: 'failed' };
  }
}
