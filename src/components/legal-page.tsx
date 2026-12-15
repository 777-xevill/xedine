import { getTranslations } from 'next-intl/server';
import { Card, PageTitle } from '@/components/ui/form';
import { LEGAL_CONTACT } from '@/lib/contact';

/** Where people write about their data (also the support address on Google's sign-in screen). */
export { LEGAL_CONTACT };

export const PRIVACY_SECTIONS = [
  'collect',
  'signIn',
  'use',
  'share',
  'safety',
  'keep',
  'contact',
] as const;
export const TERMS_SECTIONS = [
  'service',
  'account',
  'data',
  'fair',
  'ai',
  'price',
  'warranty',
  'stop',
  'law',
  'contact',
] as const;

/** The refund policy, which the card checkout (Paddle) needs on the public site (ADR 0068). */
export const REFUND_SECTIONS = ['trial', 'first', 'later', 'cancel', 'how'] as const;

/** How to have your data deleted (Meta asks for this page before Facebook sign-in goes live). */
export const DATA_DELETION_SECTIONS = ['how', 'facebook', 'what', 'when'] as const;

/** The privacy policy, terms and data deletion (needed to publish Google/Facebook sign-in, ADR 0050). */
export async function LegalPage({
  doc,
  sections,
  action,
}: {
  doc: 'privacy' | 'terms' | 'refund' | 'dataDeletion';
  sections: readonly string[];
  /** Shown right under the introduction (the data-deletion page's request button). */
  action?: React.ReactNode;
}) {
  const t = await getTranslations('legal');
  return (
    <Card>
      <PageTitle title={t(`${doc}.title`)} subtitle={t('updated')} />
      <p className="mb-6 text-sm leading-relaxed">{t(`${doc}.intro`)}</p>
      {action ? <div className="mb-6">{action}</div> : null}
      <div className="space-y-5">
        {sections.map((s) => (
          <section key={s}>
            <h2 className="mb-1 text-base font-semibold">{t(`${doc}.${s}.title`)}</h2>
            <p className="text-sm leading-relaxed text-secondary">
              {t(`${doc}.${s}.body`, { email: LEGAL_CONTACT })}
            </p>
          </section>
        ))}
      </div>
    </Card>
  );
}
