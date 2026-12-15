'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

/** The little of Paddle.js (https://developer.paddle.com/paddlejs) that the buttons use. */
type PaddleCheckoutEvent = { name?: string };
type PaddleJs = {
  Environment: { set: (environment: 'sandbox') => void };
  Initialize: (options: {
    token: string;
    eventCallback?: (event: PaddleCheckoutEvent) => void;
  }) => void;
  Checkout: {
    open: (options: {
      items: { priceId: string; quantity: number }[];
      customData: Record<string, string>;
      settings: { displayMode: 'overlay'; theme: 'dark' | 'light' };
    }) => void;
  };
};
declare global {
  interface Window {
    Paddle?: PaddleJs;
  }
}

const PADDLE_SCRIPT = 'https://cdn.paddle.com/paddle/v2/paddle.js';

export type SubscribeOption = {
  plan: 'starter' | 'pro';
  priceId: string;
  /** The words on the button, e.g. "Choose Pro — $27 a month". */
  label: string;
  featured?: boolean;
};

/**
 * Card checkout on top of the Billing page (ADR 0068). The restaurant's id and its seal ride along as custom data;
 * Paddle sends them back to `/api/webhooks/paddle`, which switches the plan on. After paying, the page re-reads
 * the plan every few seconds until it changes (usually 2–5 seconds).
 */
export function SubscribeButtons({
  token,
  sandbox,
  orgId,
  seal,
  options,
  waiting,
  failed,
}: {
  token: string;
  sandbox: boolean;
  orgId: string;
  seal: string;
  options: SubscribeOption[];
  waiting: string;
  failed: string;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  const stopWaiting = useCallback(() => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
  }, []);

  const startWaiting = useCallback(() => {
    setMessage(waiting);
    stopWaiting();
    let tries = 0;
    timer.current = window.setInterval(() => {
      tries += 1;
      router.refresh();
      if (tries >= 20) stopWaiting();
    }, 3_000);
  }, [router, waiting, stopWaiting]);

  useEffect(() => {
    const setup = () => {
      const paddle = window.Paddle;
      if (!paddle) return;
      if (sandbox) paddle.Environment.set('sandbox');
      paddle.Initialize({
        token,
        eventCallback: (event) => {
          if (event.name === 'checkout.completed') startWaiting();
        },
      });
      setReady(true);
    };
    if (window.Paddle) {
      setup();
    } else {
      const script = document.createElement('script');
      script.src = PADDLE_SCRIPT;
      script.async = true;
      script.onload = setup;
      script.onerror = () => setMessage(failed);
      document.head.appendChild(script);
    }
    return stopWaiting;
  }, [token, sandbox, failed, startWaiting, stopWaiting]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {options.map((o) => (
          <Button
            key={o.plan}
            variant={o.featured ? 'primary' : 'secondary'}
            disabled={!ready}
            onClick={() =>
              window.Paddle?.Checkout.open({
                items: [{ priceId: o.priceId, quantity: 1 }],
                customData: { org_id: orgId, seal },
                settings: { displayMode: 'overlay', theme: 'dark' },
              })
            }
          >
            {o.label}
          </Button>
        ))}
      </div>
      {message ? (
        <p role="status" className="text-sm text-secondary">
          {message}
        </p>
      ) : null}
    </div>
  );
}
