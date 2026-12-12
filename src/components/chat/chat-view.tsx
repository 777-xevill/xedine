'use client';

import { ShieldCheck, Sparkles } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import * as React from 'react';
import { flushSync } from 'react-dom';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { askAction, type AskFormState, type AskReply } from '@/modules/assistant/actions';
import { initialState } from '@/modules/tenancy/form-state';
import {
  ActionList,
  AnswerBadges,
  ModelPicker,
  useModelChoice,
  WebSources,
  type X7State,
} from './answer-extras';
import { Composer } from './composer';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** The model wrote it (badge) or the deterministic router did. */
  aiWritten: boolean;
  /** Every number passed the numeric validator, or came straight from a metric. */
  verified: boolean;
  /** The metric ids the answer cites. */
  sources: string[];
  /** ADR 0067: the model, general knowledge, web pages and prepared changes. */
  general: boolean;
  model: AskReply['model'];
  x7Note: AskReply['x7Note'];
  webSources: AskReply['webSources'];
  actions: AskReply['actions'];
}

/**
 * One ask form: the question, the org and the conversation (empty = start a new one, which the
 * server action redirects to). Remembers the question while it is in flight so it can be shown at
 * once and restored if the ask fails.
 */
function useAsk(formRef: React.RefObject<HTMLFormElement | null>, initialQuestion = '') {
  const router = useRouter();
  const [state, formAction, pending] = React.useActionState(
    async (prev: AskFormState, formData: FormData) => {
      const next = await askAction(prev, formData);
      const id = next.conversationId;
      // Inside a transition, so the question stays on screen until the page with the answer is there.
      if (id)
        React.startTransition(() => {
          if (formData.get('conversationId') !== id)
            router.push(`/${String(formData.get('orgSlug'))}/assistant?c=${id}`);
          // The sidebar's chat history lives in the org layout.
          router.refresh();
        });
      return next;
    },
    initialState,
  );
  const [value, setValue] = React.useState(initialQuestion);
  const [inFlight, setInFlight] = React.useState('');
  const [prevPending, setPrevPending] = React.useState(pending);
  if (prevPending !== pending) {
    setPrevPending(pending);
    if (pending) setValue('');
    else if (state.error) setValue(inFlight);
  }
  const askNow = (question: string) => {
    flushSync(() => setValue(question));
    formRef.current?.requestSubmit();
  };
  return { state, formAction, pending, value, setValue, inFlight, setInFlight, askNow };
}

function Hidden({
  orgId,
  orgSlug,
  conversationId,
  model,
}: {
  orgId: string;
  orgSlug: string;
  conversationId: string;
  model?: 'xedine' | 'x7';
}) {
  return (
    <>
      <input type="hidden" name="orgId" value={orgId} />
      <input type="hidden" name="orgSlug" value={orgSlug} />
      <input type="hidden" name="conversationId" value={conversationId} />
      {model ? <input type="hidden" name="model" value={model} /> : null}
    </>
  );
}

export function AssistantAvatar({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  return size === 'lg' ? (
    <Image
      src="/brand/logo-chef-192.png"
      alt=""
      width={64}
      height={64}
      className="landing-float size-16 shrink-0 rounded-[24%] shadow-[0_18px_44px_-14px_var(--brand-yellow)] ring-1 ring-edge"
    />
  ) : (
    <Image
      src="/brand/logo-chef-64.png"
      alt=""
      width={28}
      height={28}
      className="mt-0.5 size-7 shrink-0 rounded-[24%] shadow-soft ring-1 ring-edge"
    />
  );
}

export function Thinking({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3" role="status">
      <AssistantAvatar />
      <span className="inline-flex items-center gap-1 py-2" aria-label={label}>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            aria-hidden
            className="animate-pulse-dot size-1.5 rounded-full bg-purple"
            style={{ animationDelay: `${i * 0.18}s` }}
          />
        ))}
      </span>
    </div>
  );
}

/**
 * The new-chat intro (the founder's reference video): a swirl of brand light behind the greeting
 * that slowly settles into the light page over ~4.5 s, then unmounts. Decoration only: it sits
 * behind the greeting and ignores the pointer, so people can type and send while it plays.
 */
function ChatIntro() {
  const [done, setDone] = React.useState(false);
  if (done) return null;
  return (
    <div
      aria-hidden
      className="chat-intro"
      onAnimationEnd={(e) => e.animationName === 'chat-intro-fade' && setDone(true)}
    >
      <span />
    </div>
  );
}

/** The chat workspace: the conversation (or the welcome screen) with the composer docked below. */
export function ChatView({
  orgId,
  orgSlug,
  conversationId,
  messages,
  suggestions,
  aiOn,
  initialQuestion,
  firstName,
  x7,
  currency,
}: {
  orgId: string;
  orgSlug: string;
  conversationId: string;
  messages: ChatMessage[];
  suggestions: string[];
  aiOn: boolean;
  initialQuestion?: string;
  firstName: string;
  /** X7 this week (ADR 0067), or null when it is not set up. */
  x7: X7State | null;
  /** The restaurant's currency, for the prepared changes' amounts. */
  currency: string;
}) {
  const t = useTranslations('assistantPage');
  const te = useTranslations('errors');
  const formRef = React.useRef<HTMLFormElement>(null);
  const ask = useAsk(formRef, initialQuestion);
  const pick = useModelChoice(x7);
  const endRef = React.useRef<HTMLDivElement>(null);
  const isNew = messages.length === 0;
  // Played once per new chat. It stays mounted (same place in both layouts below) when the first
  // question is sent, so the glow keeps fading slowly instead of vanishing.
  const [intro] = React.useState(isNew);
  const introLayer = intro ? <ChatIntro /> : null;

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, ask.pending]);

  const error = ask.state.error ? (
    <Alert tone="danger" className="mb-3">
      {te(ask.state.error)}
    </Alert>
  ) : null;

  const form = (size: 'default' | 'hero') => (
    <form
      ref={formRef}
      action={ask.formAction}
      aria-busy={ask.pending}
      onSubmit={() => ask.setInFlight(ask.value.trim())}
    >
      <Hidden orgId={orgId} orgSlug={orgSlug} conversationId={conversationId} model={pick.model} />
      <Composer
        tools={<ModelPicker x7={x7} model={pick.model} onChange={pick.choose} />}
        size={size}
        value={ask.value}
        onChange={ask.setValue}
        pending={ask.pending}
        autoFocus
        label={t('askLabel')}
        placeholder={t('askPlaceholder')}
        sendLabel={t('ask')}
      />
    </form>
  );

  const footnote = (
    <p className="mt-2.5 text-center text-xs text-muted">
      {aiOn ? t('footnote') : t('routerMode')}
    </p>
  );

  if (isNew && !ask.pending) {
    return (
      <>
        {introLayer}
        <div className="relative z-[1] flex min-h-[calc(100dvh-3.5rem)] flex-col items-center justify-center px-4 py-10 lg:min-h-dvh">
          <div className="w-full max-w-2xl animate-rise-in">
            <div className="flex justify-center">
              <AssistantAvatar size="lg" />
            </div>
            <p className="mt-5 text-center text-sm font-medium text-purple">
              {t('hello', { name: firstName })}
            </p>
            {/* The greeting is narrative, so it may wear the gold-to-silver light (ADR 0009). */}
            <h1 className="text-brand mt-2 animate-figure pb-1 text-center text-[2.25rem] leading-tight font-bold tracking-[-0.035em] text-balance sm:text-[2.75rem]">
              {t('greeting')}
            </h1>
            <div className="mt-8">
              {error}
              {form('hero')}
              {footnote}
            </div>
            {suggestions.length > 0 ? (
              <ul
                className="mt-6 flex flex-wrap justify-center gap-2"
                aria-label={t('suggestionsLabel')}
              >
                {suggestions.map((s, i) => (
                  <li
                    key={s}
                    className="animate-rise-in"
                    style={{ animationDelay: `${180 + i * 60}ms` }}
                  >
                    <button
                      type="button"
                      onClick={() => ask.askNow(s)}
                      className="glass rounded-full px-4 py-2 text-sm text-secondary transition duration-300 hover:-translate-y-0.5 hover:border-brand-yellow/40 hover:text-foreground"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {introLayer}
      <div className="relative z-[1] flex h-[calc(100dvh-3.5rem)] flex-col lg:h-dvh">
        <h1 className="sr-only">{t('title')}</h1>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ol className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-8 pb-6 sm:px-6">
            {messages.map((m) =>
              m.role === 'user' ? (
                <li key={m.id} className="flex justify-end">
                  <p className="max-w-[85%] rounded-3xl rounded-br-lg bg-surface-elevated px-4 py-2.5 whitespace-pre-line">
                    {m.text}
                  </p>
                </li>
              ) : (
                <li key={m.id} className="flex gap-3">
                  <AssistantAvatar />
                  <div className="min-w-0 flex-1">
                    <p className="leading-7 whitespace-pre-line">{m.text}</p>
                    <WebSources sources={m.webSources} />
                    <ActionList
                      orgId={orgId}
                      orgSlug={orgSlug}
                      currency={currency}
                      actions={m.actions}
                    />
                    {m.aiWritten ||
                    m.verified ||
                    m.sources.length > 0 ||
                    m.model === 'x7' ||
                    m.x7Note ? (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <AnswerBadges model={m.model} x7Note={m.x7Note} general={m.general} />
                        {m.aiWritten ? (
                          <Badge tone="accent" icon={<Sparkles />}>
                            {t('aiWritten')}
                          </Badge>
                        ) : null}
                        {m.verified ? (
                          <Badge tone="success" icon={<ShieldCheck />}>
                            {t('verified')}
                          </Badge>
                        ) : null}
                        {m.sources.length > 0 ? (
                          <span className="text-xs text-muted">
                            {t('sources', { list: m.sources.join(', ') })}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </li>
              ),
            )}
            {ask.pending ? (
              <>
                <li className="flex justify-end">
                  <p className="max-w-[85%] rounded-3xl rounded-br-lg bg-surface-elevated px-4 py-2.5 whitespace-pre-line">
                    {ask.inFlight}
                  </p>
                </li>
                <li>
                  <Thinking label={t('thinking')} />
                </li>
              </>
            ) : null}
          </ol>
          <div ref={endRef} />
        </div>
        <div className="bg-gradient-to-t from-background from-60% to-transparent px-4 pt-2 pb-4 sm:px-6">
          <div className="mx-auto w-full max-w-3xl">
            {error}
            {form('default')}
            {footnote}
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * The home screen's "ask anything" box: starts a new conversation and opens it (ADR 0024).
 */
export function AskBox({ orgId, orgSlug }: { orgId: string; orgSlug: string }) {
  const t = useTranslations('assistantPage');
  const te = useTranslations('errors');
  const formRef = React.useRef<HTMLFormElement>(null);
  const ask = useAsk(formRef);
  return (
    <form
      ref={formRef}
      action={ask.formAction}
      aria-busy={ask.pending}
      onSubmit={() => ask.setInFlight(ask.value.trim())}
      className={cn('w-full')}
    >
      {ask.state.error ? (
        <Alert tone="danger" className="mb-3">
          {te(ask.state.error)}
        </Alert>
      ) : null}
      <Hidden orgId={orgId} orgSlug={orgSlug} conversationId="" />
      <Composer
        value={ask.value}
        onChange={ask.setValue}
        pending={ask.pending}
        label={t('askLabel')}
        placeholder={t('homePlaceholder')}
        sendLabel={t('ask')}
      />
    </form>
  );
}
