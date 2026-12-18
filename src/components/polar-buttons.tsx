'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  openPortalAction,
  startCheckoutAction,
  type CheckoutResult,
} from '@/modules/billing/checkout';

export type PolarOption = {
  plan: 'starter' | 'pro';
  billing: 'monthly' | 'yearly';
  label: string;
  featured?: boolean;
};

/**
 * The Billing page's card buttons (ADR 0071): each asks the server for a Polar address and goes there. Back
 * from paying (`justPaid`), the page re-reads the plan every few seconds until Polar's message has arrived.
 */
export function PolarButtons({
  orgSlug,
  options,
  portal,
  justPaid,
  waiting,
  failed,
  billingLabels,
  startBilling = 'monthly',
}: {
  orgSlug: string;
  options: PolarOption[];
  /** The words on the Monthly / Yearly switch, shown when yearly plans are on sale. */
  billingLabels?: { monthly: string; yearly: string };
  /** The billing picked at sign-up, chosen first. */
  startBilling?: 'monthly' | 'yearly';
  /** The words on the "manage my payment" button, shown when given. */
  portal?: string;
  justPaid: boolean;
  waiting: string;
  failed: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const [billing, setBilling] = useState(startBilling);
  const hasYearly = Boolean(billingLabels) && options.some((o) => o.billing === 'yearly');
  const shown = options.filter((o) => o.billing === (hasYearly ? billing : 'monthly'));

  useEffect(() => {
    if (!justPaid) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      router.refresh();
      if (tries >= 20) window.clearInterval(timer);
    }, 3_000);
    return () => window.clearInterval(timer);
  }, [justPaid, router]);

  const go = (ask: () => Promise<CheckoutResult>) =>
    start(async () => {
      setError(false);
      const result = await ask();
      if ('url' in result) window.location.assign(result.url);
      else setError(true);
    });

  return (
    <div className="space-y-3">
      {hasYearly && billingLabels ? (
        <div className="inline-flex rounded-full border border-[color-mix(in_srgb,var(--brand-silver)_20%,transparent)] p-0.5 text-xs font-semibold">
          {(['monthly', 'yearly'] as const).map((b) => (
            <button
              key={b}
              type="button"
              aria-pressed={billing === b}
              onClick={() => setBilling(b)}
              className={cn(
                'rounded-full px-3 py-1.5 transition-colors',
                billing === b
                  ? 'bg-[var(--brand-yellow)] text-[var(--brand-grey)]'
                  : 'text-[color:var(--text-secondary)]',
              )}
            >
              {billingLabels[b]}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-3">
        {shown.map((o) => (
          <Button
            key={`${o.plan}-${o.billing}`}
            variant={o.featured ? 'primary' : 'secondary'}
            disabled={pending}
            onClick={() => go(() => startCheckoutAction(orgSlug, o.plan, o.billing))}
          >
            {o.label}
          </Button>
        ))}
        {portal ? (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => go(() => openPortalAction(orgSlug))}
          >
            {portal}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-secondary">
          {failed}
        </p>
      ) : justPaid ? (
        <p role="status" className="text-sm text-secondary">
          {waiting}
        </p>
      ) : null}
    </div>
  );
}
