'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { PAY_WITH } from './pricing';

/**
 * Each way to pay with its own mark, in the company's colours (the founder, 2026-12-17): the bKash and Nagad
 * app icons, and Visa and Mastercard on white for the card.
 */
const MARKS = {
  card: [
    { src: '/brand/pay/visa.svg', width: 28, height: 9 },
    { src: '/brand/pay/mastercard.svg', width: 21, height: 13 },
  ],
  bkash: [{ src: '/brand/pay/bkash.webp', width: 20, height: 20 }],
  nagad: [{ src: '/brand/pay/nagad.webp', width: 20, height: 20 }],
} as const;

/** The ways to pay a plan: on the home page's pricing and on sign-up. */
export function PayChips() {
  const t = useTranslations('landing3d.day.pricing');
  return PAY_WITH.map((w) => (
    <span
      key={w}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[color-mix(in_srgb,var(--brand-silver)_18%,transparent)] py-1 pr-2 pl-1 font-semibold text-[color:var(--text-secondary)]"
    >
      {MARKS[w].map((m) =>
        w === 'card' ? (
          <span key={m.src} className="grid h-5 w-8 place-items-center rounded-[5px] bg-white">
            <Image src={m.src} alt="" width={m.width} height={m.height} />
          </span>
        ) : (
          <Image
            key={m.src}
            src={m.src}
            alt=""
            width={m.width}
            height={m.height}
            className="rounded-[5px]"
          />
        ),
      )}
      {t(`wallets.${w}`)}
    </span>
  ));
}
