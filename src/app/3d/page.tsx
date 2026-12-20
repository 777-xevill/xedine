import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DayPage } from '@/components/landing-3d/day-page';
import { SiteFooter } from '@/components/landing-3d/site-footer';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('home.nav');
  return { title: t('cafe3d') };
}

/**
 * One day in a café with Xedine, in real-time 3D (ADR 0064). It was the home page until ADR 0073; now it is
 * the "See the café in 3D" page, with the same footer.
 */
export default function CafeDayPage() {
  return <DayPage footer={<SiteFooter />} />;
}
