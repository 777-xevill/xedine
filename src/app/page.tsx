import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { HomePage } from '@/components/home/home-page';
import { createClient } from '@/lib/db/supabase-server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('home.meta');
  return { title: { absolute: t('title') }, description: t('description') };
}

/**
 * The home page is a plain SaaS landing page that opens at once (ADR 0073, the founder's choice 2026-12-21:
 * the 3D day took about 4 s); the 3D café day is one tap away on /3d. Someone already signed in goes
 * straight to their restaurant.
 */
export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: orgs } = await supabase
      .from('organizations')
      .select('slug')
      .order('name')
      .limit(1);
    const first = orgs?.[0];
    redirect(first ? `/${first.slug}` : '/onboarding');
  }

  return <HomePage />;
}
