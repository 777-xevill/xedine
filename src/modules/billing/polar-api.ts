import 'server-only';
import { z } from 'zod';

/** The two calls made to Polar (ADR 0071): open a checkout, and open the customer's billing portal. */
async function post(path: string, body: Record<string, unknown>): Promise<unknown> {
  const base =
    process.env.POLAR_ENV === 'sandbox' ? 'https://sandbox-api.polar.sh' : 'https://api.polar.sh';
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN ?? ''}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`polar_${res.status}`);
  return res.json();
}

export async function createPolarCheckout(args: {
  productId: string;
  orgId: string;
  seal: string;
  email: string | undefined;
  successUrl: string;
}): Promise<string> {
  const body = {
    products: [args.productId],
    external_customer_id: args.orgId,
    metadata: { org_id: args.orgId, seal: args.seal },
    success_url: args.successUrl,
  };
  const json = await post('/v1/checkouts/', { ...body, customer_email: args.email }).catch((e) => {
    // Polar refuses an address it cannot deliver to (422): the buyer then types one on its page.
    if (args.email && e instanceof Error && e.message === 'polar_422')
      return post('/v1/checkouts/', body);
    throw e;
  });
  return z.object({ url: z.url() }).parse(json).url;
}

export async function createPolarPortal(orgId: string, returnUrl: string): Promise<string> {
  const json = await post('/v1/customer-sessions/', {
    external_customer_id: orgId,
    return_url: returnUrl,
  });
  return z.object({ customer_portal_url: z.url() }).parse(json).customer_portal_url;
}
