'use client';

import { useRef, type ReactNode } from 'react';

/**
 * The phone menu (ADR 0073): a plain <details> that works before any JavaScript, and closes itself once a
 * link inside it is tapped so it never covers the section the visitor jumped to.
 */
export function PhoneMenu({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details
      ref={ref}
      className="relative md:hidden"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a')) ref.current?.removeAttribute('open');
      }}
    >
      {summary}
      {children}
    </details>
  );
}
