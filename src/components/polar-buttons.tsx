'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import {
  openPortalAction,
  startCheckoutAction,
  type CheckoutResult,
} from '@/modules/billing/checkout';

export type PolarOption = { plan: 'starter' | 'pro'; label: string; featured?: boolean };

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
}: {
  orgSlug: string;
  options: PolarOption[];
  /** The words on the "manage my payment" button, shown when given. */
  portal?: string;
  justPaid: boolean;
  waiting: string;
  failed: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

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
      <div className="flex flex-wrap gap-3">
        {options.map((o) => (
          <Button
            key={o.plan}
            variant={o.featured ? 'primary' : 'secondary'}
            disabled={pending}
            onClick={() => go(() => startCheckoutAction(orgSlug, o.plan))}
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
