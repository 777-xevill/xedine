import {
  ArrowRight,
  BellRing,
  Box,
  Boxes,
  Building2,
  ChefHat,
  CloudRain,
  CreditCard,
  Leaf,
  Menu,
  MessageCircle,
  Receipt,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Star,
  TrendingUp,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { AzSection } from '@/components/landing-3d/az-section';
import { PricingSection } from '@/components/landing-3d/pricing-section';
import { TRIAL_DAYS } from '@/components/landing-3d/pricing';
import { SiteFooter } from '@/components/landing-3d/site-footer';
import { DEFAULT_LOCALE, formatNumber, isLocale } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';
import { countryName, TARGET_COUNTRIES } from '@/modules/social/culture';
import { homeDisplay, homeText } from './fonts';
import { HeroVideo, type HeroFilm } from './hero-video';
import { PhoneMenu } from './phone-menu';
import { PlatformTabs } from './platform-tabs';

/**
 * The founder's film for the hero frame (16:9, music and voice, 52 s), made in E:\Editing and encoded for the
 * web into `public/home/` (1080p 5 MB, 720p 2.6 MB). A new cut gets a new name (r07…): the files are cached a
 * year. `null` brings back the still made of the app's own cards.
 */
const HERO_VIDEO: HeroFilm | null = {
  wide: '/home/xedine-film-r06-1080.mp4',
  small: '/home/xedine-film-r06-720.mp4',
  poster: '/home/xedine-film-r06-poster.webp',
};

/**
 * xedine.org's home page (ADR 0073): a SaaS landing page after the founder's reference (nory.ai), in grey,
 * silver and yellow. It is plain HTML and CSS with one small client part (the platform tabs) plus the
 * pricing and A–Z list it shares with the 3D day, so it opens at once. The 3D café lives on /3d.
 * No made-up proof: no ratings, logos, quotes or results we do not have; only true facts about Xedine.
 */
export async function HomePage() {
  const [raw, messages, t, tc] = await Promise.all([
    getLocale(),
    getMessages(),
    getTranslations('home'),
    getTranslations('common'),
  ]);
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const n = (v: number) => formatNumber(v, locale);
  const days = TRIAL_DAYS;
  const countries = TARGET_COUNTRIES.map((c) => countryName(c, locale));

  const crew = [
    { id: 'leaks', icon: <Wallet className="size-5" aria-hidden /> },
    { id: 'brief', icon: <BellRing className="size-5" aria-hidden /> },
    { id: 'guard', icon: <ShieldCheck className="size-5" aria-hidden /> },
    { id: 'bazar', icon: <ShoppingBasket className="size-5" aria-hidden /> },
    { id: 'ask', icon: <Sparkles className="size-5" aria-hidden /> },
    { id: 'safety', icon: <Leaf className="size-5" aria-hidden /> },
  ] as const;

  const why = [
    { id: 'proof', icon: <Receipt className="size-14" aria-hidden />, tilt: 'rotate-[-6deg]' },
    { id: 'one', icon: <Boxes className="size-14" aria-hidden />, tilt: 'rotate-[4deg]' },
    { id: 'branches', icon: <Building2 className="size-14" aria-hidden />, tilt: 'rotate-[-3deg]' },
  ] as const;

  const tabIcons = {
    sell: <CreditCard className="size-5" aria-hidden />,
    stock: <Box className="size-5" aria-hidden />,
    profit: <TrendingUp className="size-5" aria-hidden />,
    guests: <Star className="size-5" aria-hidden />,
    team: <Users className="size-5" aria-hidden />,
  } as const;
  const tabs = (Object.keys(tabIcons) as (keyof typeof tabIcons)[]).map((id) => ({
    id,
    name: t(`platform.tabs.${id}.name`),
    title: t(`platform.tabs.${id}.title`),
    body: t(`platform.tabs.${id}.body`),
    points: [t(`platform.tabs.${id}.p1`), t(`platform.tabs.${id}.p2`), t(`platform.tabs.${id}.p3`)],
    icon: tabIcons[id],
  }));

  const news = [
    { id: 'x7', icon: <Sparkles className="size-6" aria-hidden /> },
    { id: 'weather', icon: <CloudRain className="size-6" aria-hidden /> },
    { id: 'card', icon: <CreditCard className="size-6" aria-hidden /> },
    { id: 'food', icon: <Utensils className="size-6" aria-hidden /> },
  ] as const;

  const navLinks = [
    { href: '#platform', label: t('nav.platform') },
    { href: '#ai', label: t('nav.ai') },
    { href: '#pricing', label: t('nav.pricing') },
  ];

  return (
    <div className={cn('home', homeDisplay.variable, homeText.variable)}>
      {/* A thin note above the bar, like the reference's. */}
      <div className="home-announce px-4 py-2 text-center text-[0.8125rem] font-medium">
        <a href="#ai" className="inline-flex items-center gap-1.5 hover:underline">
          {t('announce')} <span className="font-semibold">{t('announceLink')}</span>
          <ArrowRight className="size-3.5" aria-hidden />
        </a>
      </div>

      <header className="home-nav sticky top-0 z-40">
        <nav className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label={tc('appName')}>
            <Image
              src="/brand/logo-chef-64.png"
              alt=""
              width={32}
              height={32}
              priority
              className="rounded-[24%]"
            />
            <span className="home-display text-xl text-[color:var(--home-silver)]">
              {tc('appName')}
            </span>
          </Link>
          <ul className="hidden items-center gap-6 text-[0.9375rem] font-medium md:flex">
            {navLinks.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="opacity-85 transition hover:opacity-100">
                  {l.label}
                </a>
              </li>
            ))}
            <li>
              <Link
                href="/3d"
                prefetch={false}
                className="inline-flex items-center gap-1.5 opacity-85 transition hover:opacity-100"
              >
                <ChefHat className="size-4" aria-hidden />
                {t('nav.cafe3d')}
              </Link>
            </li>
          </ul>
          <div className="ms-auto flex items-center gap-2 sm:gap-3">
            <LocaleSwitcher className="hidden sm:flex" />
            <Link
              href="/sign-in"
              className="hidden px-2 text-[0.9375rem] font-medium opacity-90 hover:opacity-100 sm:inline"
            >
              {tc('signIn')}
            </Link>
            <Link
              href="/sign-up"
              className="home-btn home-btn-solid min-h-10 px-4 text-[0.9375rem]"
            >
              {tc('signUp')}
            </Link>
            {/* Phones: the same links in a menu that works without JavaScript. */}
            <PhoneMenu
              summary={
                <summary
                  aria-label={t('nav.menu')}
                  className="grid size-10 cursor-pointer list-none place-items-center rounded-lg border border-[color:color-mix(in_srgb,var(--home-silver)_25%,transparent)] [&::-webkit-details-marker]:hidden"
                >
                  <Menu className="size-5" aria-hidden />
                </summary>
              }
            >
              <div className="home-card absolute end-0 top-12 grid w-60 gap-1 p-2 text-[color:var(--home-grey)]">
                {navLinks.map((l) => (
                  <a
                    key={l.href}
                    href={l.href}
                    className="rounded-lg px-3 py-2.5 font-medium hover:bg-[color:var(--home-pale)]"
                  >
                    {l.label}
                  </a>
                ))}
                <Link
                  href="/3d"
                  prefetch={false}
                  className="rounded-lg px-3 py-2.5 font-medium hover:bg-[color:var(--home-pale)]"
                >
                  {t('nav.cafe3d')}
                </Link>
                <Link
                  href="/sign-in"
                  className="rounded-lg px-3 py-2.5 font-medium hover:bg-[color:var(--home-pale)]"
                >
                  {tc('signIn')}
                </Link>
                <div className="px-1 pt-1 pb-1">
                  <LocaleSwitcher />
                </div>
              </div>
            </PhoneMenu>
          </div>
        </nav>
      </header>

      <main id="main">
        {/* Hero */}
        <section className="relative px-4 pt-14 pb-24 text-center sm:px-6 sm:pt-20 sm:pb-32">
          <div className="home-rise mx-auto flex w-fit flex-wrap items-center justify-center gap-2">
            <span className="home-badge">
              <Sparkles className="size-3.5 text-[color:var(--home-yellow)]" aria-hidden />
              {t('hero.badge')}
            </span>
            <span className="home-badge">{t('hero.badgeTag')}</span>
          </div>
          <h1 className="home-display home-rise home-rise-1 mx-auto mt-7 max-w-4xl text-[2.6rem] sm:text-6xl lg:text-7xl">
            {t('hero.titleLead')}{' '}
            <span className="text-[color:var(--home-yellow)]">{t('hero.titleAccent')}</span>
          </h1>
          <p className="home-rise home-rise-2 mx-auto mt-6 max-w-2xl text-lg leading-relaxed opacity-85 sm:text-xl">
            {t('hero.body')}
          </p>
          <div className="home-rise home-rise-3 mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/sign-up" className="home-btn home-btn-solid">
              {t('hero.start', { days: n(days) })}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link href="/3d" prefetch={false} className="home-btn home-btn-ghost">
              <ChefHat className="size-4" aria-hidden />
              {t('hero.cafe3d')}
            </Link>
          </div>
          <p className="home-rise home-rise-3 mt-4 text-sm opacity-65">{t('hero.note')}</p>

          <div className="home-rise home-rise-4 mx-auto mt-14 max-w-5xl sm:mt-16">
            <HeroFrame t={t} name={tc('appName')} />
          </div>
        </section>

        {/* Where Xedine works: the reference's logo strip, but true: the countries it is built for. */}
        <section className="home-panel home-yellow !py-14 sm:!py-16" aria-labelledby="home-band">
          <h2 id="home-band" className="home-display-soft text-center text-lg sm:text-xl">
            {t('band.title', { count: n(countries.length) })}
          </h2>
          <div className="home-marquee mt-8 overflow-hidden">
            <ul className="home-marquee-track gap-10 pe-10" aria-hidden={false}>
              {[...countries, ...countries].map((c, i) => (
                <li
                  key={`${c}-${i}`}
                  aria-hidden={i >= countries.length}
                  className="home-display flex items-center gap-10 text-2xl whitespace-nowrap sm:text-3xl"
                >
                  {c}
                  <span className="size-2 rounded-full bg-[color:var(--home-grey)]" aria-hidden />
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* The AI crew */}
        <section id="ai" className="home-panel home-grey scroll-mt-16" aria-labelledby="home-crew">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-3xl text-center">
              <p className="text-sm font-semibold tracking-wide text-[color:var(--home-yellow)] uppercase">
                {t('crew.eyebrow')}
              </p>
              <h2 id="home-crew" className="home-display mt-4 text-4xl sm:text-6xl">
                {t('crew.title')}
              </h2>
              <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed opacity-80">
                {t('crew.body')}
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/sign-up" className="home-btn home-btn-solid">
                  {t('crew.start')}
                </Link>
                <a href="#everything" className="home-btn home-btn-ghost">
                  {t('crew.all')}
                </a>
              </div>
            </div>
            <ul className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {crew.map((c) => (
                <li key={c.id} data-reveal className="home-crew p-6">
                  <span className="home-icon size-11">{c.icon}</span>
                  <h3 className="home-display-soft mt-5 text-xl text-[color:var(--home-silver)]">
                    {t(`crew.items.${c.id}.title`)}
                  </h3>
                  <p className="mt-2 leading-relaxed opacity-75">{t(`crew.items.${c.id}.body`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Why owners switch */}
        <section className="home-panel home-white" aria-labelledby="home-why">
          <div className="mx-auto max-w-6xl">
            <h2 id="home-why" className="home-display text-center text-4xl sm:text-5xl">
              {t('why.title')}
            </h2>
            <ul className="mt-16 grid gap-12 md:grid-cols-3 md:gap-10">
              {why.map((w, i) => (
                <li key={w.id} data-reveal>
                  <div className="home-art">
                    <span
                      className="home-art-disc size-[62%] bg-[color:var(--home-yellow)]"
                      style={{ left: `${10 + i * 8}%`, top: `${14 + (i % 2) * 10}%` }}
                      aria-hidden
                    />
                    <span
                      className="home-art-disc size-[30%] bg-[color:var(--home-grey)]"
                      style={{ right: `${8 + i * 4}%`, bottom: `${10 + i * 3}%` }}
                      aria-hidden
                    />
                    <span
                      className={cn(
                        'home-card absolute inset-[30%] grid place-items-center',
                        w.tilt,
                        i % 2 ? 'home-float-late' : 'home-float',
                      )}
                      aria-hidden
                    >
                      {w.icon}
                    </span>
                  </div>
                  <h3 className="home-display-soft mt-8 text-2xl sm:text-[1.75rem]">
                    {t(`why.items.${w.id}.title`)}
                  </h3>
                  <p className="home-muted mt-4 text-lg leading-relaxed">
                    {t(`why.items.${w.id}.body`)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* True facts in big figures (the reference's results band; we show no results we do not have). */}
        <section className="home-panel home-yellow" aria-labelledby="home-facts">
          <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
            <div>
              <h2 id="home-facts" className="home-display text-4xl sm:text-5xl">
                {t('facts.title')}
              </h2>
              <Link href="/sign-up" className="home-btn home-btn-dark mt-8">
                {t('facts.cta')}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            <dl className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
              {[
                { figure: n(countries.length), label: t('facts.countries') },
                { figure: n(2), label: t('facts.languages') },
                { figure: n(days), label: t('facts.trial') },
                { figure: t('facts.offlineFigure'), label: t('facts.offline') },
              ].map((f) => (
                <div key={f.label} className="home-stat flex flex-col-reverse pt-4">
                  <dt className="mt-3 text-[0.9375rem] font-medium">{f.label}</dt>
                  <dd className="home-stat-figure text-6xl sm:text-7xl">{f.figure}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Explore the platform */}
        <section
          id="platform"
          className="home-panel home-pale scroll-mt-16"
          aria-labelledby="home-platform"
        >
          <div className="mx-auto max-w-6xl">
            <p className="text-sm font-semibold tracking-wide uppercase opacity-70">
              {t('platform.eyebrow')}
            </p>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-6">
              <h2 id="home-platform" className="home-display max-w-2xl text-4xl sm:text-5xl">
                {t('platform.title')}
              </h2>
              <a href="#everything" className="home-btn home-btn-ghost">
                {t('platform.more')}
              </a>
            </div>
            <PlatformTabs tabs={tabs} />
          </div>
        </section>

        {/* What's new (the reference's "specials"): real features shipped. */}
        <section className="home-panel home-white" aria-labelledby="home-news">
          <div className="mx-auto max-w-6xl">
            <p className="text-sm font-semibold tracking-wide uppercase opacity-70">
              {t('news.eyebrow')}
            </p>
            <h2 id="home-news" className="home-display mt-3 text-4xl sm:text-5xl">
              {t('news.title')}
            </h2>
            <ul className="-mx-5 mt-12 flex snap-x gap-4 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
              {news.map((item) => (
                <li key={item.id} className="home-news w-[78%] shrink-0 snap-start p-6 sm:w-auto">
                  <span className="home-icon size-12">{item.icon}</span>
                  <p className="mt-10 text-xs font-semibold tracking-wide uppercase opacity-60">
                    {t('news.tag')}
                  </p>
                  <h3 className="home-display-soft mt-2 text-xl">{t(`news.items.${item.id}`)}</h3>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Pricing and the A–Z list: the same as on the 3D day (the founder: pricing stays as it is). */}
        <div className="home-panel home-grey !px-0 !pt-4 !pb-0">
          <NextIntlClientProvider
            messages={{ common: messages.common, landing3d: { day: messages.landing3d.day } }}
          >
            <PricingSection />
            <AzSection storyHref="/3d" />
          </NextIntlClientProvider>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

type T = Awaited<ReturnType<typeof getTranslations<'home'>>>;

/**
 * The hero's big frame. With a video set it plays it; until then a still made of the app's own cards: the
 * morning brief, a leak with its proof, Stock Guard and a question to the assistant. No figures in it.
 */
function HeroFrame({ t, name }: { t: T; name: string }) {
  if (HERO_VIDEO)
    return (
      <div className="home-frame home-frame-film">
        <HeroVideo
          film={HERO_VIDEO}
          words={{
            withSound: t('film.withSound'),
            mute: t('film.mute'),
            unmute: t('film.unmute'),
            play: t('film.play'),
            label: t('film.label'),
          }}
        />
      </div>
    );
  return (
    <div className="home-frame text-start" role="img" aria-label={t('hero.body')}>
      <div className="absolute inset-0 grid place-items-center p-5 sm:p-10">
        <div className="grid w-full max-w-4xl items-center gap-4 sm:grid-cols-2 sm:gap-6">
          <div className="grid gap-4">
            <MockCard className="home-float">
              <div className="flex items-start gap-3">
                <Image
                  src="/brand/logo-chef-64.png"
                  alt=""
                  width={44}
                  height={44}
                  className="size-11 shrink-0 rounded-[24%]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="font-semibold">
                      {name} · {t('mock.brief')}
                    </p>
                    <p className="shrink-0 text-xs opacity-55">{t('mock.briefTime')}</p>
                  </div>
                  <p className="mt-0.5 text-[0.9375rem] leading-snug opacity-80">
                    {t('mock.briefBody')}
                  </p>
                </div>
              </div>
            </MockCard>
            <MockCard
              tag={t('mock.leakTag')}
              icon={<Wallet className="size-4" aria-hidden />}
              strong
            >
              <p className="font-semibold">{t('mock.leakTitle')}</p>
              <p className="mt-1 text-sm opacity-70">{t('mock.leakBody')}</p>
            </MockCard>
          </div>
          <div className="hidden gap-4 sm:grid">
            <MockCard
              tag={t('mock.stockTag')}
              icon={<ShieldCheck className="size-4" aria-hidden />}
              className="home-float-late"
            >
              <p className="font-semibold">{t('mock.stockTitle')}</p>
              <p className="mt-1 text-sm opacity-70">{t('mock.stockBody')}</p>
            </MockCard>
            <MockCard
              tag={t('mock.askTag')}
              icon={<MessageCircle className="size-4" aria-hidden />}
            >
              <p className="rounded-xl rounded-ee-sm bg-[color:var(--home-grey)] px-4 py-3 text-[0.9375rem] text-[color:var(--home-silver)]">
                {t('mock.askQuestion')}
              </p>
            </MockCard>
            <MockCard
              tag={t('mock.tillTag')}
              icon={<ChefHat className="size-4" aria-hidden />}
              className="home-float"
            >
              <p className="font-medium">{t('mock.tillBody')}</p>
            </MockCard>
          </div>
          <div className="grid gap-4 sm:hidden">
            <MockCard
              tag={t('mock.stockTag')}
              icon={<ShieldCheck className="size-4" aria-hidden />}
            >
              <p className="font-semibold">{t('mock.stockTitle')}</p>
              <p className="mt-1 text-sm opacity-70">{t('mock.stockBody')}</p>
            </MockCard>
          </div>
        </div>
      </div>
    </div>
  );
}

function MockCard({
  tag,
  icon,
  strong,
  className,
  children,
}: {
  tag?: string;
  icon?: ReactNode;
  strong?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'home-card p-4 sm:p-5',
        strong && 'ring-2 ring-[color:var(--home-yellow)]',
        className,
      )}
    >
      {tag ? (
        <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[color:var(--home-yellow)] px-2.5 py-1 text-xs font-semibold">
          {icon}
          {tag}
        </p>
      ) : null}
      {children}
    </div>
  );
}
