import { Camera, CircleAlert, RotateCw, Send } from 'lucide-react'
import { type ReactNode, type RefObject, type SyntheticEvent, useEffect, useId, useRef, useState } from 'react'

import { textDirection } from '@laffa/shared'

import { cn } from '../lib/utils'
import { Button } from './button'
import { fieldBox, fieldText } from './field-box'

type ChatListProps = {
  label: string
  /** Of the newest one. Another key is something new. */
  lastKey: string
  /** Whoever wrote the newest one wants to see it. */
  isLastMine: boolean
  /** On the button that leads to something new. */
  newLabel: string
  children: ReactNode
}

/** What was said, the newest at the bottom. It follows what comes, unless somebody reads further up. */
export function ChatList({ label, lastKey, isLastMine, newLabel, children }: ChatListProps) {
  const root = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const isAtEnd = useRef(true)
  const [hasNew, setHasNew] = useState(false)
  const isFirst = useRef(true)

  useEffect(() => {
    if (!end.current) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        isAtEnd.current = entry?.isIntersecting ?? true
        if (isAtEnd.current) setHasNew(false)
      },
      // Behind what stands at the bottom of the page is near enough.
      { rootMargin: '0px 0px 160px 0px' },
    )
    observer.observe(end.current)
    return () => observer.disconnect()
  }, [])

  const show = () => {
    setHasNew(false)
    // In a box of its own only the box moves: what is around it may be a form that somebody fills in.
    const box = root.current?.parentElement
    if (box && getComputedStyle(box).overflowY === 'auto') box.scrollTop = box.scrollHeight
    else end.current?.scrollIntoView({ block: 'nearest' })
  }
  useEffect(() => {
    if (isFirst.current || isLastMine || isAtEnd.current) show()
    else setHasNew(true)
    isFirst.current = false
    // Only for something new: who wrote it does not change.
  }, [lastKey])

  // Its place changes when a tablet is turned, and also right after that: the parts of the page do not all follow in one go.
  useEffect(() => {
    if (!root.current?.parentElement) return
    const observer = new ResizeObserver(() => {
      if (isAtEnd.current) show()
    })
    observer.observe(root.current.parentElement)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={root} className="flex min-w-0 flex-col">
      <div role="log" aria-label={label}>
        <ol className="flex flex-col gap-2">{children}</ol>
      </div>
      {hasNew && (
        <Button type="button" variant="secondary" onClick={show} className="sticky bottom-24 z-10 mt-2 min-h-11 self-center px-4 text-small shadow-md lg:bottom-2">
          {newLabel}
        </Button>
      )}
      <div ref={end} aria-hidden className="scroll-mb-28" />
    </div>
  )
}

type ChatBubbleProps = {
  isMine: boolean
  /** Who wrote it. The side says it as well, but not to a screen reader. */
  name: string
  /** For somebody who reads both sides, and is on neither. */
  isNameShown?: boolean
  time: string
  dateTime: string
  /** Of a message that is not in the chat yet. */
  state?: { text: string; isFailed: boolean; retryLabel: string; onRetry(): void }
  children: ReactNode
}

export function ChatBubble({ isMine, name, isNameShown, time, dateTime, state, children }: ChatBubbleProps) {
  return (
    <li
      data-mine={isMine}
      className={cn(
        'max-w-[84%] rounded-2xl px-3.5 py-2 text-option wrap-anywhere',
        isMine ? 'self-end rounded-ee-lg bg-navy-800 text-white' : 'self-start rounded-ss-lg bg-card shadow-sm',
        state && !state.isFailed && 'opacity-60',
      )}
    >
      <p className={cn(isNameShown ? 'text-caption' : 'sr-only', isMine ? 'text-navy-100' : 'text-muted-foreground')}>
        <bdi>{name}</bdi>
      </p>
      {children}
      {state ? (
        <p className="flex items-center gap-1.5 text-caption text-navy-100">
          {state.isFailed && <CircleAlert aria-hidden className="size-3.5 shrink-0" />}
          <span role="status">{state.text}</span>
          {state.isFailed && (
            <button
              type="button"
              onClick={state.onRetry}
              className="ms-1 inline-flex min-h-11 cursor-pointer items-center gap-1 px-1 font-extrabold text-white underline focus-visible:outline-2 focus-visible:outline-white"
            >
              <RotateCw aria-hidden className="size-3.5" />
              {state.retryLabel}
            </button>
          )}
        </p>
      ) : (
        <time dateTime={dateTime} className={cn('block text-caption', isMine ? 'text-navy-100' : 'text-muted-foreground')}>
          {time}
        </time>
      )}
    </li>
  )
}

const LINES = { sand: 'bg-sand-200 text-sand-800', teal: 'bg-teal-50 text-teal-700', red: 'bg-red-50 text-red-700' }

/** Something that happened, or that both should know. */
export const ChatLine = ({ tone = 'sand', isWide, children }: { tone?: keyof typeof LINES; /** For more than a few words. */ isWide?: boolean; children: ReactNode }) => (
  <li className={cn('text-caption wrap-anywhere', isWide ? 'rounded-xl px-3.5 py-2' : 'self-center rounded-full px-3 py-1 text-center', LINES[tone])}>{children}</li>
)

/** Something larger than a message, such as a quote. */
export const ChatCard = ({ children }: { children: ReactNode }) => <li className="overflow-hidden rounded-2xl border-[1.5px] border-navy-200 bg-card">{children}</li>

type ChatComposerProps = {
  ref: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange(value: string): void
  onSend(): void
  /** Left out when no more photos go. */
  onPhoto?(file: File): void
  /** Something is there to be sent. */
  canSend: boolean
  /** Enter sends on a computer. The keyboard of a phone has no other way to a new line. */
  isEnterSend: boolean
  maxLength: number
  /** The id of what is wrong with it. */
  errorId?: string
  labels: { write: string; send: string; photo: string }
}

export function ChatComposer({ ref, value, onChange, onSend, onPhoto, canSend, isEnterSend, maxLength, errorId, labels }: ChatComposerProps) {
  const id = useId()
  function submit(event?: SyntheticEvent) {
    event?.preventDefault()
    if (!canSend) return
    onSend()
    // The keyboard of a phone stays open for the next one.
    ref.current?.focus()
  }
  return (
    <form onSubmit={submit} className="flex items-end gap-2">
      {onPhoto && (
        <label
          className="flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-navy-50 text-navy-800 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          htmlFor={id}
        >
          <Camera aria-hidden className="size-5" />
          <input
            id={id}
            type="file"
            accept="image/*"
            aria-label={labels.photo}
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0]
              // The same photo can be chosen again.
              event.target.value = ''
              if (file) onPhoto(file)
            }}
          />
        </label>
      )}
      <textarea
        ref={ref}
        dir={textDirection(value)}
        rows={1}
        value={value}
        maxLength={maxLength}
        placeholder={labels.write}
        aria-label={labels.write}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        enterKeyHint={isEnterSend ? 'send' : 'enter'}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // While a word is being composed, Enter belongs to it.
          if (isEnterSend && event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event)
        }}
        className={cn(
          fieldBox,
          fieldText,
          'h-auto max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-3xl px-4 py-2.5 field-sizing-content focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-navy-100 focus-visible:outline-2 focus-visible:outline-transparent aria-invalid:border-danger rtl:placeholder-shown:[direction:rtl]',
        )}
      />
      <Button type="submit" size="icon" disabled={!canSend} aria-label={labels.send}>
        <Send aria-hidden className="rtl:-scale-x-100" />
      </Button>
    </form>
  )
}
