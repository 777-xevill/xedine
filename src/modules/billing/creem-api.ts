import 'server-only';
import { z } from 'zod';

/** The two calls made to Creem (ADR 0074): open a checkout, and open the customer's billing portal. */
async function post(path: string, body: Record<string, unknown>): Promise<unknown> {
  const base =
    process.env.CREEM_ENV === 'test' ? 'https://test-api.creem.io' : 'https://api.creem.io';
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'x-api-key': process.env.CREEM_API_KEY ?? '', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`creem_${res.status}`);
  return res.json();
}

export async function createCreemCheckout(args: {
  productId: string;
  orgId: string;
  seal: string;
  email: string | undefined;
  successUrl: string;
  requestId: string;
}): Promise<string> {
  const body = {
    product_id: args.productId,
    request_id: args.requestId,
    success_url: args.successUrl,
    metadata: { org_id: args.orgId, seal: args.seal },
  };
  const json = await post('/v1/checkouts', {
    ...body,
    ...(args.email ? { customer: { email: args.email } } : {}),
  }).catch((e) => {
    // An address Creem refuses: the buyer types one on its page instead.
    if (args.email && e instanceof Error && /^creem_4\d\d$/.test(e.message))
      return post('/v1/checkouts', body);
    throw e;
  });
  return z.object({ checkout_url: z.url() }).parse(json).checkout_url;
}

export async function createCreemPortal(customerId: string): Promise<string> {
  const json = await post('/v1/customers/billing', { customer_id: customerId });
  return z.object({ customer_portal_link: z.url() }).parse(json).customer_portal_link;
}
