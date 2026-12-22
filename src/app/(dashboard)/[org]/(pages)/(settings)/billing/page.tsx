import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { getLocale, getTranslations } from 'next-intl/server';
import { APP_COOKIE, isAppCookie } from '@/lib/android-app';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardTitle, Hint, PageTitle, Stat } from '@/components/ui/form';
import { PLANS, YEARLY_OFF_PERCENT, yearlyMonthly } from '@/components/landing-3d/pricing';
import { PolarButtons } from '@/components/polar-buttons';
import { SubscribeButtons } from '@/components/subscribe-buttons';
import { createClient } from '@/lib/db/supabase-server';
import { formatMoney, formatBps, formatNumber, type Locale } from '@/lib/i18n/format';
import { now } from '@/lib/time/clock';
import { creemIsReady } from '@/modules/billing/creem';
import { orgSeal } from '@/modules/billing/paddle';
import { getOrgContext } from '@/modules/tenancy/context';

const TONE = {
  trialing: 'info',
  active: 'success',
  past_due: 'warning',
  canceled: 'danger',
  trial_expired: 'danger',
} as const;

/**
 * Billing (ROADMAP Phase 10, ADR 0008 provisional prices): the plan, what it includes, what next month
 * costs and this month's usage. Payment is by invoice until a provider is chosen (ADR 0023 §6).
 */
export default async function BillingPage({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const { org } = await params;
  const { paid } = await searchParams;
  const ctx = await getOrgContext(org);
  if (!ctx.roles.includes('owner') && !ctx.roles.includes('accountant')) notFound();
  const [t, locale, jar] = await Promise.all([getTranslations('billing'), getLocale(), cookies()]);
  const loc = locale as Locale;
  const inApp = isAppCookie(jar.get(APP_COOKIE)?.value);
  const supabase = await createClient();
  const { data } = await supabase.rpc('metric_billing', {
    p_org: ctx.org.id,
    p_now: now().toISOString(),
  });
  const b = ((data ?? []) as Record<string, unknown>[])[0];
  if (!b) notFound();
  const status = b.status as keyof typeof TONE;
  const bdt = (v: unknown) => formatMoney(Number(v ?? 0), loc, 'BDT', { poisha: 'never' });

  // Starter and Pro cost what the home page says, for the restaurant; only the chain plan is priced per branch.
  const listed = PLANS.find((p) => p.code === (b.plan_code === 'growth' ? 'pro' : b.plan_code));

  // Card checkout through Creem (ADR 0074) when it is set up, otherwise Polar (ADR 0071); with either, Paddle's
  // is not shown. The same buttons serve both: the server picks the partner.
  const creemReady = creemIsReady(process.env);
  const polarReady =
    (creemReady ||
      Boolean(
        process.env.POLAR_ACCESS_TOKEN &&
        process.env.POLAR_WEBHOOK_SECRET &&
        process.env.POLAR_SEAL_SECRET &&
        process.env.POLAR_PRODUCT_STARTER &&
        process.env.POLAR_PRODUCT_PRO,
      )) &&
    !inApp;
  // Yearly (25% off, the home page's price) is on sale once both yearly products are set.
  const yearlyReady = creemReady
    ? Boolean(process.env.CREEM_PRODUCT_STARTER_YEARLY && process.env.CREEM_PRODUCT_PRO_YEARLY)
    : Boolean(process.env.POLAR_PRODUCT_STARTER_YEARLY && process.env.POLAR_PRODUCT_PRO_YEARLY);
  const polarOptions =
    status === 'active'
      ? []
      : PLANS.flatMap((p) => [
          {
            plan: p.code,
            billing: 'monthly' as const,
            featured: p.featured,
            label: t('subscribe.choose', {
              plan: t(`subscribe.names.${p.code}`),
              price: formatMoney(p.minor, loc, p.currency, { poisha: 'never' }),
            }),
          },
          ...(yearlyReady
            ? [
                {
                  plan: p.code,
                  billing: 'yearly' as const,
                  featured: p.featured,
                  label: t('subscribe.chooseYear', {
                    plan: t(`subscribe.names.${p.code}`),
                    price: formatMoney(yearlyMonthly(p.minor) * 12, loc, p.currency, {
                      poisha: 'never',
                    }),
                  }),
                },
              ]
            : []),
        ]);
  // The billing picked on the plans before sign-up (saved on the account) is shown first.
  const { data: who } = await supabase.auth.getUser();
  const startBilling: 'monthly' | 'yearly' =
    who.user?.user_metadata?.plan_billing === 'yearly' ? 'yearly' : 'monthly';
  // The portal exists only for a restaurant that has paid by card (every such change is audited).
  const { count: polarPayments } = polarReady
    ? await supabase
        .from('audit_log')
        .select('id', { count: 'exact', head: true })
        .eq('org_id', ctx.org.id)
        .in('action', ['subscription.creem', 'subscription.polar'])
    : { count: 0 };
  const hasPayment = (status === 'active' || status === 'past_due') && Boolean(polarPayments);

  // Card checkout (ADR 0068): shown only when Paddle is set up, never inside the Play Store app (ADR 0065),
  // and only while the restaurant has no paid plan running (changing a paid plan goes through Paddle's portal).
  const token = process.env.PADDLE_CLIENT_TOKEN;
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  const priceOf = { starter: process.env.PADDLE_PRICE_STARTER, pro: process.env.PADDLE_PRICE_PRO };
  const portal = process.env.PADDLE_PORTAL_URL;
  const checkoutReady =
    Boolean(token && secret && priceOf.starter && priceOf.pro) && !inApp && !polarReady;
  const options = checkoutReady
    ? PLANS.flatMap((p) => {
        const priceId = priceOf[p.code];
        if (!priceId) return [];
        return [
          {
            plan: p.code,
            priceId,
            featured: p.featured,
            label: t('subscribe.choose', {
              plan: t(`subscribe.names.${p.code}`),
              price: formatMoney(p.minor, loc, p.currency, { poisha: 'never' }),
            }),
          },
        ];
      })
    : [];
  const seal = checkoutReady && secret ? await orgSeal(ctx.org.id, secret) : '';

  return (
    <>
      <PageTitle title={t('title')} subtitle={t('subtitle')} />
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-secondary">{t('plan')}</p>
            <p className="text-2xl font-bold">{t(`plans.${b.plan_code as string}`)}</p>
          </div>
          <StatusBadge tone={TONE[status] ?? 'neutral'}>{t(`status.${status}`)}</StatusBadge>
        </div>
        {b.trial_ends ? (
          <p className="mt-2 text-sm text-secondary">
            {t(status === 'trial_expired' ? 'trialEnded' : 'trialEnds', {
              date: String(b.trial_ends),
            })}
          </p>
        ) : null}
      </Card>
      {polarReady && (polarOptions.length > 0 || hasPayment) ? (
        <Card className="mb-6 p-5">
          {status === 'active' ? null : <CardTitle>{t('subscribe.title')}</CardTitle>}
          <Hint className="mb-3">
            {t(status === 'active' ? 'subscribe.manage' : 'subscribe.body')}
          </Hint>
          <PolarButtons
            orgSlug={ctx.org.slug}
            options={polarOptions}
            portal={hasPayment ? t('subscribe.portal') : undefined}
            justPaid={paid === '1' && status !== 'active'}
            waiting={t('subscribe.waiting')}
            failed={t('subscribe.failed')}
            startBilling={startBilling}
            billingLabels={
              yearlyReady
                ? {
                    monthly: t('subscribe.monthly'),
                    yearly: t('subscribe.yearly', {
                      pct: formatNumber(YEARLY_OFF_PERCENT, loc),
                    }),
                  }
                : undefined
            }
          />
        </Card>
      ) : null}
      {options.length > 0 && token && status !== 'active' ? (
        <Card className="mb-6 p-5">
          <CardTitle>{t('subscribe.title')}</CardTitle>
          <Hint className="mb-3">{t('subscribe.body')}</Hint>
          <SubscribeButtons
            token={token}
            sandbox={process.env.PADDLE_ENV === 'sandbox'}
            orgId={ctx.org.id}
            seal={seal}
            options={options}
            waiting={t('subscribe.waiting')}
            failed={t('subscribe.failed')}
          />
        </Card>
      ) : null}
      {checkoutReady && status === 'active' && portal ? (
        <Card className="mb-6 p-5">
          <Hint>{t('subscribe.manage')}</Hint>
          <a className="mt-2 inline-block text-sm underline" href={portal}>
            {t('subscribe.portal')}
          </a>
        </Card>
      ) : null}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t('branches')} value={formatNumber(Number(b.branches), loc)} />
        {listed ? (
          <Stat
            label={t('priceMonth')}
            value={formatMoney(listed.minor, loc, listed.currency, { poisha: 'never' })}
          />
        ) : (
          <>
            <Stat label={t('pricePerBranch')} value={bdt(b.price_per_branch_poisha)} />
            <Stat
              label={t('discount')}
              value={
                Number(b.pilot_discount_bps) > 0
                  ? formatBps(Number(b.pilot_discount_bps), loc)
                  : '—'
              }
            />
            <Stat label={t('monthly')} value={bdt(b.monthly_amount_poisha)} />
          </>
        )}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardTitle>{t('includesTitle')}</CardTitle>
          <ul className="space-y-2 text-sm">
            <li>
              <StatusBadge tone={b.ai_included ? 'success' : 'neutral'}>
                {t(b.ai_included ? 'aiYes' : 'aiNo')}
              </StatusBadge>
            </li>
            <li>
              <StatusBadge tone={b.whatsapp_included ? 'success' : 'neutral'}>
                {t(b.whatsapp_included ? 'waYes' : 'waNo')}
              </StatusBadge>
            </li>
          </ul>
          <Hint className="mt-3">{t(`planBody.${b.plan_code as string}`)}</Hint>
        </Card>
        <Card>
          <CardTitle>{t('usageTitle')}</CardTitle>
          <dl className="grid grid-cols-2 gap-2 text-sm tabular-nums">
            <dt className="text-secondary">{t('aiRequests')}</dt>
            <dd className="text-end">{formatNumber(Number(b.ai_requests_month), loc)}</dd>
            <dt className="text-secondary">{t('messages')}</dt>
            <dd className="text-end">{formatNumber(Number(b.messages_month), loc)}</dd>
          </dl>
          {/* Google Play does not allow naming a payment method outside Play inside the app (ADR 0065). */}
          {inApp ? null : <Hint className="mt-3">{t('paymentNote')}</Hint>}
        </Card>
      </div>
    </>
  );
}
