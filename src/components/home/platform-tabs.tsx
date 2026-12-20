'use client';

import { Check } from 'lucide-react';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type PlatformTab = {
  id: string;
  name: string;
  title: string;
  body: string;
  points: readonly string[];
  icon: ReactNode;
};

/**
 * "Explore the platform" (ADR 0073): the parts of Xedine as tabs on the left, the open one on the right with
 * its three points. Arrow keys move between tabs (the ARIA tabs pattern).
 */
export function PlatformTabs({ tabs }: { tabs: readonly PlatformTab[] }) {
  const [open, setOpen] = useState(0);
  const base = useId();
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = (open + step + tabs.length) % tabs.length;
    setOpen(next);
    document.getElementById(`${base}-tab-${next}`)?.focus();
  };
  const tab = tabs[open]!;
  return (
    <div className="mt-12 grid gap-6 lg:grid-cols-[18rem_1fr] lg:gap-10">
      <div
        role="tablist"
        aria-orientation="vertical"
        onKeyDown={onKey}
        className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-visible"
      >
        {tabs.map((t, i) => (
          <button
            key={t.id}
            id={`${base}-tab-${i}`}
            type="button"
            role="tab"
            aria-selected={i === open}
            aria-controls={`${base}-panel`}
            tabIndex={i === open ? 0 : -1}
            onClick={() => setOpen(i)}
            className="home-tab flex shrink-0 items-center gap-3 px-4 py-3 lg:px-5 lg:py-4"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[color:var(--home-yellow)] text-[color:var(--home-grey)]">
              {t.icon}
            </span>
            <span className="home-display-soft text-base whitespace-nowrap lg:text-lg">
              {t.name}
            </span>
          </button>
        ))}
      </div>
      <div
        key={tab.id}
        id={`${base}-panel`}
        role="tabpanel"
        aria-labelledby={`${base}-tab-${open}`}
        className="home-tabpanel home-card grid gap-8 p-6 sm:p-10 md:grid-cols-2 md:items-center"
      >
        <div>
          <h3 className="home-display text-3xl sm:text-4xl">{tab.title}</h3>
          <p className="home-muted mt-4 text-lg leading-relaxed">{tab.body}</p>
        </div>
        <ul className="grid gap-3">
          {tab.points.map((p, i) => (
            <li
              key={p}
              className={cn(
                'flex items-center gap-3 rounded-xl bg-[color:var(--home-pale)] px-4 py-4 text-base font-medium',
                i === 0 && 'home-float',
                i === 2 && 'home-float-late',
              )}
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[color:var(--home-grey)] text-[color:var(--home-yellow)]">
                <Check className="size-4" aria-hidden />
              </span>
              {p}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
