'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { QrCode } from '@/components/qr-code';
import { formatMoney, formatDateTime, type Locale } from '@/lib/i18n/format';
import { tillPlace } from './till-place';
import { taxKindOf } from '@/modules/social/culture';
import type { OrderLine, OrderRow, ReceiptInfo } from './client';
import { billRows } from './local-order';
import { usePaperWidth } from './paper-width';
import { rollPageRule } from './print-page';
import { useTill } from './till-context';

/**
 * The printable sheet (ARCHITECTURE.md: Phase 1 browser print, 58/80mm). Rendered off-screen at all
 * times and only made visible by the print stylesheet (globals.css `.print-sheet`), so printing is
 * just `window.print()` — no PDF library, no server round trip, and it works offline.
 *
 * TODO(verify): the Mushak 6.3 layout (BIN, legal name, address, VAT lines) must be confirmed with
 * an accountant before these receipts are presented as compliant (ADR 0012 §2).
 */
export function Receipt({
  kind,
  order,
  lines,
  info,
  tableName,
  locale,
  memberUrl = null,
}: {
  kind: 'receipt' | 'kot';
  order: OrderRow;
  lines: OrderLine[];
  info: ReceiptInfo;
  tableName: string | null;
  locale: Locale;
  /** The customer's member-card link: printed as a QR under the total (ADR 0042). */
  memberUrl?: string | null;
}) {
  const t = useTranslations('pos');
  const tp = useTranslations('place');
  const { device } = useTill();
  const width = usePaperWidth();
  const sheet = useRef<HTMLDivElement>(null);
  // The paper's size goes with the sheet: as wide as the roll, as long as this receipt.
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const style = document.createElement('style');
    document.head.append(style);
    const measure = () => {
      style.textContent = rollPageRule(Number(width), el.offsetHeight);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => {
      observer.disconnect();
      style.remove();
    };
  }, [width]);
  const money = (poisha: number) =>
    formatMoney(poisha, locale, tillPlace().currency, { poisha: 'always' });
  const { subtotalPoisha, discountPoisha } = billRows(order);
  const activeLines = lines.filter((l) => l.status === 'active');
  const number =
    order.order_number !== null ? t('orderNumber', { number: order.order_number }) : null;

  if (typeof document === 'undefined') return null;
  // Straight under <body>, so the print stylesheet can drop the whole till and print only this.
  return createPortal(
    <div ref={sheet} className="print-sheet" data-width={width} aria-hidden>
      {kind === 'receipt' ? (
        <>
          <p className="center bold">{info.legalName ?? info.orgName}</p>
          <p className="center">{device.branchName}</p>
          {info.address ? <p className="center">{info.address}</p> : null}
          {info.phone ? <p className="center">{info.phone}</p> : null}
          {info.bin ? (
            <p className="center">
              {tillPlace().country === 'BD'
                ? t('receiptBin', { bin: info.bin })
                : t('receiptTaxNo', { bin: info.bin })}
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p className="center bold big">{t('kotLabel')}</p>
          <p className="center">{device.branchName}</p>
        </>
      )}
      {number ? <p className="center bold">{number}</p> : null}
      {tableName ? <p className="center">{tableName}</p> : null}
      <p className="center">{formatDateTime(new Date(order.placed_at), locale, tillPlace().tz)}</p>
      <div className="rule" />
      {activeLines.map((l) => (
        <div key={l.id}>
          <div className="row">
            <span>
              {l.quantity} × {l.name_snapshot}
            </span>
            {kind === 'receipt' ? <span>{money(l.total_poisha)}</span> : null}
          </div>
          {l.notes ? <p>&nbsp;&nbsp;{l.notes}</p> : null}
        </div>
      ))}
      <div className="rule" />
      {kind === 'receipt' ? (
        <>
          <div className="row">
            <span>{t('subtotal')}</span>
            <span>{money(subtotalPoisha)}</span>
          </div>
          {discountPoisha > 0 ? (
            <div className="row">
              <span>{t('discount')}</span>
              <span>-{money(discountPoisha)}</span>
            </div>
          ) : null}
          <div className="row">
            <span>{t('vat', { tax: tp(`taxNames.${taxKindOf(tillPlace().country)}`) })}</span>
            <span>{money(order.vat_poisha)}</span>
          </div>
          {order.service_charge_poisha > 0 ? (
            <div className="row">
              <span>{t('serviceCharge')}</span>
              <span>{money(order.service_charge_poisha)}</span>
            </div>
          ) : null}
          <div className="rule" />
          <div className="row bold">
            <span>{t('total')}</span>
            <span>{money(order.total_poisha)}</span>
          </div>
          <div className="rule" />
          <p className="center">
            {order.invoice_no ?? `${order.provisional_receipt_no ?? ''} (${t('provisional')})`}
          </p>
          {info.footer ? <p className="center">{info.footer}</p> : null}
          {memberUrl ? (
            <>
              <div className="rule" />
              <p className="center bold">{t('receiptMemberCard')}</p>
              <QrCode value={memberUrl} label={t('memberCard')} className="mx-auto block w-32" />
              <p className="center">{t('receiptMemberHint')}</p>
            </>
          ) : null}
        </>
      ) : null}
    </div>,
    document.body,
  );
}
