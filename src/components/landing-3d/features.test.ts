import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import bn from '@/messages/bn.json';
import en from '@/messages/en.json';
import { FEATURES } from './features';
import { BEATS } from './story';

const ROOT = join(__dirname, '..', '..', '..');
const day = { en: en.landing3d.day, bn: bn.landing3d.day };

describe('every feature, A to Z, in the 3D day (ADR 0064)', () => {
  it('shows every feature in at least one moment', () => {
    const shown = new Set(BEATS.flatMap((b) => b.features));
    const missing = FEATURES.filter((f) => !shown.has(f.id)).map((f) => f.id);
    expect(missing).toEqual([]);
  });

  it('shows only features Xedine has', () => {
    const known = new Set<string>(FEATURES.map((f) => f.id));
    const unknown = BEATS.flatMap((b) => b.features).filter((f) => !known.has(f));
    expect(unknown).toEqual([]);
  });

  it('points every feature at the code that is it', () => {
    const gone = FEATURES.filter((f) => !existsSync(join(ROOT, f.source))).map(
      (f) => `${f.id}: ${f.source}`,
    );
    expect(gone).toEqual([]);
  });

  it('names and explains every feature, and tells every moment, in Bangla and English', () => {
    for (const lang of ['en', 'bn'] as const) {
      const features = day[lang].features as Record<string, { name: string; line: string }>;
      const beats = day[lang].beats as Record<
        string,
        { time: string; place: string; title: string; body: string }
      >;
      for (const f of FEATURES) {
        expect(features[f.id]?.name, `${lang} ${f.id}`).toBeTruthy();
        expect(features[f.id]?.line, `${lang} ${f.id}`).toBeTruthy();
      }
      for (const b of BEATS) {
        for (const k of ['time', 'place', 'title', 'body'] as const)
          expect(beats[b.id]?.[k], `${lang} ${b.id}.${k}`).toBeTruthy();
      }
    }
  });

  it('does not promise automatic posting on the public page (the founder, 2026-12-16)', () => {
    for (const lang of ['en', 'bn'] as const) {
      const { pricing, features, beats, screens } = day[lang];
      expect(JSON.stringify({ pricing, features, beats, screens })).not.toMatch(
        /autopilot|posts? (it|them) |tiktok|instagram|অটোপাইলট|টিকটক|ইনস্টাগ্রাম/i,
      );
    }
  });

  it('does not advertise AI posters or videos on the public page (the founder, ADR 0069)', () => {
    for (const lang of ['en', 'bn'] as const) {
      const { pricing, features, beats, screens } = day[lang];
      // The drawn café keeps a framed poster on its wall (screens.posterHead): only the words count.
      const words = Object.values(screens).join(' ');
      const plans = { ...pricing, partner: null };
      expect(JSON.stringify({ plans, features, beats, words })).not.toMatch(
        /posters?\b|\bvideos?\b|পোস্টার|ছোট ভিডিও/i,
      );
    }
  });

  it('keeps the moments in the order of the day', () => {
    const hours = BEATS.map((b) => b.hour);
    expect(hours).toEqual([...hours].sort((a, b) => a - b));
  });
});
