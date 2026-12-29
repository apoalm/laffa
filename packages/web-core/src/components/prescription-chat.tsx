import { type ChatAuthor, type ChatEntry, quotedCents, signedMediaQuery } from '@laffa/api'
import { cairoDaysAgo, formatClock, formatDateTime, formatNumber, formatPrice, textDirection } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { ChatBubble, ChatCard, ChatComposer, ChatLine, ChatList } from '@laffa/ui/components/chat'
import { FieldError } from '@laffa/ui/components/field-error'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { UploadField } from '@laffa/ui/components/upload-field'
import { ZoomPhoto } from '@laffa/ui/components/zoom-photo'
import { useQuery } from '@tanstack/react-query'
import { Camera, Check, Lock } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { type ChatState, MAX_MESSAGE } from '../lib/use-chat'
import { useIsWide } from '../lib/use-is-wide'
import { canRetry } from '../lib/use-photo-upload'
import { useSupabase } from '../lib/use-supabase'
import { useLocale } from '../locale/use-locale'
import { LoadFailed } from './load-failed'
import { Loading } from './loading'

function Photo({ path, label, isSmall }: { path: string; label: string; isSmall?: boolean }) {
  const { t } = useTranslation()
  const link = useQuery(signedMediaQuery(useSupabase(), path))
  const size = isSmall ? 'size-18' : 'h-28 w-40'
  if (!link.data) return <Skeleton className={`${size} rounded-lg`} />
  return (
    <div className={`${size} shrink-0`}>
      <ZoomPhoto
        label={label}
        src={link.data}
        openLabel={t('upload.open', { name: label })}
        closeLabel={t('common.close')}
        // The link lives for a few minutes, and the chat may be open for longer.
        onError={() => link.isStale && void link.refetch()}
        className={isSmall ? 'h-18' : 'h-28'}
      />
    </div>
  )
}

export type QuoteEntry = Extract<ChatEntry, { kind: 'quote' }>
type EventEntry = Extract<ChatEntry, { kind: 'event' }>

type ChatTexts = {
  /** Under every quote: what it comes to for whoever looks. */
  sums(itemCents: number, deliveryCents: number): readonly (readonly [label: string, cents: number])[]
  accepted: string
  /** For an end that has no words of its own here. */
  event(entry: EventEntry, time: string): string
  blocked?(by: ChatAuthor, time: string): string
  blockedNote?: string
}

type QuoteCardProps = { quote: QuoteEntry; deliveryCents: number; texts: ChatTexts; now: number; clock(iso: string): string; actions?: ReactNode }

function QuoteCard({ quote, deliveryCents, texts, now, clock, actions }: QuoteCardProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const { items, state, expiresAt, prepMinutes, note, at } = quote
  const isOver = isPriceOver(quote, now)
  return (
    <ChatCard>
      <section aria-labelledby={titleId}>
        <header className="flex flex-wrap items-center justify-between gap-2 bg-navy-50 px-3.5 py-2.5">
          <h3 id={titleId} className="text-body font-extrabold">
            {t('chat.quote')}
          </h3>
          {state === 'accepted' && (
            <Badge variant="open">
              <Check aria-hidden />
              {texts.accepted}
            </Badge>
          )}
          {state === 'replaced' && <Badge variant="closed">{t('chat.replaced')}</Badge>}
          {isOver && <Badge variant="closed">{t('chat.expired')}</Badge>}
          {state === 'open' && !isOver && expiresAt && <span className="text-hint text-muted-foreground">{t('chat.validUntil', { time: clock(expiresAt) })}</span>}
        </header>
        <div className="px-3.5 pb-3.5">
          <ul className="divide-y divide-sand-200 border-b border-sand-200">
            {items.map((item) => (
              <li key={item.id} className="flex gap-3 py-2 text-option">
                <span className="min-w-6 shrink-0 font-extrabold text-orange-700">{item.unitCents === null ? '–' : `${formatNumber(item.pieces, locale)}×`}</span>
                {item.unitCents === null ? (
                  <s className="min-w-0 flex-1 text-muted-foreground wrap-anywhere">{t('chat.notAvailable', { name: `\u2068${item.name}\u2069` })}</s>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 font-extrabold wrap-anywhere">
                      <bdi>{item.name}</bdi>
                    </span>
                    <span className="shrink-0 font-extrabold">{formatPrice(item.pieces * item.unitCents, locale)}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
          <dl className="divide-y divide-sand-200 border-b border-sand-200">
            {texts.sums(quotedCents(items), deliveryCents).map(([label, cents], index, all) => (
              <div key={label} className="flex items-center justify-between gap-3 py-2">
                <dt className="text-small text-muted-foreground">{label}</dt>
                <dd className={index === all.length - 1 ? 'text-title font-extrabold' : 'text-small font-semibold'}>{formatPrice(cents, locale)}</dd>
              </div>
            ))}
          </dl>
          {note && (
            <p dir="auto" className="pt-2 text-small wrap-anywhere">
              {note}
            </p>
          )}
          <p className="pt-2 text-hint text-muted-foreground">{t('chat.ready', { count: prepMinutes, time: clock(at) })}</p>
          {actions && <div className="flex flex-col gap-2 pt-3">{actions}</div>}
        </div>
      </section>
    </ChatCard>
  )
}

/** The talk may go on after the price ran out. */
export const isPriceOver = ({ state, expiresAt }: Pick<QuoteEntry, 'state' | 'expiresAt'>, now: number) =>
  state === 'open' && expiresAt !== null && Date.parse(expiresAt) <= now

type PrescriptionChatProps = {
  state: ChatState
  names: Record<ChatAuthor, string>
  /** What both sides should know, at the beginning. */
  about?: string
  now: number
  texts: ChatTexts
  /** What there is to do with the quote that counts. */
  quoteActions?(quote: QuoteEntry): ReactNode
}

/** Everything that was said about a prescription, with its quotes. An admin sees who is who, and all of every quote. */
export function PrescriptionChat({ state, names, about, now, texts, quoteActions }: PrescriptionChatProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { me, chat, outgoing } = state
  if (!chat) return state.error ? <LoadFailed error={state.error} isRetrying={state.isRetrying} onRetry={state.onRetry} /> : <Loading />
  const isAdmin = me === null
  const clock = (iso: string) => (cairoDaysAgo(iso, now) === 0 ? formatClock(iso, locale) : formatDateTime(iso, locale))
  const bubble = (by: ChatAuthor, at: string) => ({
    // An admin has the pharmacy on the side of whoever answers.
    isMine: isAdmin ? by === 'pharmacy' : by === me, time: clock(at), dateTime: at, name: names[by], isNameShown: isAdmin,
  })
  const words = (body: string | null) =>
    body && (
      <p dir={textDirection(body)} className="whitespace-pre-line">
        {body}
      </p>
    )
  const photoLabel = (by: ChatAuthor) => t('chat.photoOf', { name: `\u2068${names[by]}\u2069` })

  const draw = (entry: ChatEntry) => {
    switch (entry.kind) {
      case 'sent':
        return (
          <ChatBubble key={entry.key} {...bubble('customer', entry.at)}>
            <div className="flex flex-wrap gap-2 py-1">
              {entry.photos.map((path, index) => (
                <Photo key={path} path={path} isSmall label={entry.photos.length === 1 ? t('chat.prescription') : `${t('chat.prescription')} ${index + 1}`} />
              ))}
            </div>
            {words(entry.note)}
          </ChatBubble>
        )
      case 'message':
        return (
          <ChatBubble key={entry.key} {...bubble(entry.by, entry.at)}>
            {entry.photo && (
              <div className="py-1">
                <Photo path={entry.photo} label={photoLabel(entry.by)} />
              </div>
            )}
            {words(entry.body)}
          </ChatBubble>
        )
      case 'quote':
        if (entry.state === 'replaced' && !isAdmin) {
          return (
            <li key={entry.key} className="flex items-center justify-between gap-2 rounded-xl border bg-card px-3.5 py-2 text-small text-muted-foreground">
              <span>
                {t('chat.oldQuote', { time: clock(entry.at) })} <s>{formatPrice(texts.sums(quotedCents(entry.items), chat.deliveryCents).at(-1)?.[1] ?? 0, locale)}</s>
              </span>
              <Badge variant="closed">{t('chat.replaced')}</Badge>
            </li>
          )
        }
        return (
          <QuoteCard
            key={entry.key}
            quote={entry}
            deliveryCents={chat.deliveryCents}
            texts={texts}
            now={now}
            clock={clock}
            actions={chat.isOpen && entry.state === 'open' && !isPriceOver(entry, now) && quoteActions?.(entry)}
          />
        )
      case 'event': {
        const isGood = entry.event === 'accepted' || entry.event === 'delivered'
        const time = clock(entry.at)
        const text = entry.event === 'delivered' || entry.event === 'orderClosed' ? t(`chat.${entry.event}`, { time }) : texts.event(entry, time)
        return (
          <ChatLine key={entry.key} tone={isGood ? 'teal' : entry.event === 'rejected' ? 'red' : 'sand'}>
            {text}
            {entry.reason && (
              <>
                <br />
                <bdi>{entry.reason}</bdi>
              </>
            )}
          </ChatLine>
        )
      }
      case 'blocked':
        return (
          <ChatLine key={entry.key} tone="red" isWide>
            <span className="block font-extrabold">{texts.blocked?.(entry.by, clock(entry.at))}</span>
            <span dir={textDirection(entry.body)} className="block font-normal whitespace-pre-line">
              {entry.body}
            </span>
            <span className="block font-normal">{texts.blockedNote}</span>
          </ChatLine>
        )
    }
  }
  const last = chat.entries.at(-1)
  return (
    <ChatList
      label={t('chat.tab')}
      newLabel={t('chat.newMessage')}
      lastKey={outgoing.at(-1)?.id ?? last?.key ?? ''}
      isLastMine={outgoing.length > 0 || (last?.kind === 'message' && last.by === me)}
    >
      {about && <ChatLine isWide>{about}</ChatLine>}
      {chat.entries.map(draw)}
      {outgoing.map((one) => (
        <ChatBubble
          key={one.id}
          isMine
          name={me ? names[me] : ''}
          time=""
          dateTime={one.at}
          state={{ isFailed: one.isFailed, text: t(one.isFailed ? 'chat.failed' : 'chat.sending'), retryLabel: t('common.retry'), onRetry: () => state.retry(one.id) }}
        >
          {one.photo && (
            <div className="py-1">
              <Photo path={one.photo} label={me ? photoLabel(me) : ''} />
            </div>
          )}
          {words(one.body)}
        </ChatBubble>
      ))}
    </ChatList>
  )
}

/** In the place of the field, for somebody who may only read. */
export const ChatNote = ({ children }: { children: ReactNode }) => (
  <p role="status" className="flex items-center gap-2.5 rounded-xl bg-background px-3.5 py-3 text-small text-muted-foreground">
    <Lock aria-hidden className="size-5 shrink-0" />
    <span>{children}</span>
  </p>
)

/** Where a message is written. Once the chat is closed, it says so, and gives back what nobody sent. */
export function ChatWriter({ state, label }: { state: ChatState; label: string }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const errorId = useId()
  const { chat, attachment, problem, photosLeft } = state
  if (!chat) return null
  if (!chat.isOpen) {
    return (
      <div className="flex flex-col gap-2">
        <ChatNote>{t('chat.closed')}</ChatNote>
        {state.draft && (
          <p className="text-small text-muted-foreground wrap-anywhere">
            {t('chat.failed')}: <bdi>{state.draft}</bdi>
          </p>
        )}
      </div>
    )
  }
  const canAttach = photosLeft > 0
  const photoTexts = {
    running: t('upload.running'), done: t('upload.done'), failed: t('upload.failed'), cancel: t('upload.cancel', { name: t('chat.photoReady') }),
    remove: t('upload.remove', { name: t('chat.photoReady') }),
  }
  return (
    <div className="flex flex-col gap-2">
      {problem && (
        <FieldError id={errorId}>{t(problem === 'contact_not_allowed' ? 'chat.blocked' : problem === 'too_many_photos' ? 'chat.photosFull' : `errors.${problem}`)}</FieldError>
      )}
      {attachment.status !== 'empty' && (
        <UploadField
          label={t('chat.photoReady')}
          hint=""
          icon={Camera}
          state={{ ...attachment, error: attachment.error && t(`errors.${attachment.error}`), canRetry: canRetry(attachment) }}
          onPick={attachment.pick}
          onRetry={attachment.retry}
          onRemove={attachment.remove}
          texts={photoTexts}
        />
      )}
      {state.hasOldPhoto && (
        <UploadField
          label={t('chat.photoReady')} hint="" icon={Camera} state={{ status: 'done' }} onPick={attachment.pick} onRetry={() => {}} onRemove={state.dropPhoto} texts={photoTexts}
        />
      )}
      {!canAttach && attachment.status === 'empty' && <p className="text-hint text-muted-foreground">{t('chat.photosFull')}</p>}
      <ChatComposer
        ref={state.field}
        value={state.draft}
        onChange={state.setDraft}
        onSend={state.send}
        onPhoto={canAttach ? attachment.pick : undefined}
        canSend={state.canSend}
        isEnterSend={isWide}
        maxLength={MAX_MESSAGE}
        errorId={problem ? errorId : undefined}
        labels={{ write: label, send: t('chat.send'), photo: t('chat.photo') }}
      />
    </div>
  )
}
