'use client';

import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { Segmented } from '@/components/ui/segmented';
import { getPaperWidth, setPaperWidth, type PaperWidth } from './device-storage';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** The receipt paper this till prints on; every sheet on screen follows a change at once. */
export const usePaperWidth = (): PaperWidth =>
  useSyncExternalStore(subscribe, getPaperWidth, () => '80');

/** "Printer paper: 80 mm / 58 mm", next to the print button. Remembered on this device. */
export function PaperWidthChoice() {
  const t = useTranslations('pos');
  const width = usePaperWidth();
  return (
    <div className="flex items-center justify-center gap-2 text-xs text-secondary">
      <span>{t('paperWidth')}</span>
      <Segmented
        label={t('paperWidth')}
        value={width}
        onChange={(next) => {
          setPaperWidth(next);
          listeners.forEach((fn) => fn());
        }}
        size="sm"
        options={[
          { value: '80', label: t('paper80') },
          { value: '58', label: t('paper58') },
        ]}
      />
    </div>
  );
}
