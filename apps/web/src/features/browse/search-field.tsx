import { cn } from '@laffa/ui/lib/utils'
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const FIELD = 'flex h-12 min-w-0 items-center gap-3 rounded-full bg-background px-4 text-small'
/** So that a word is asked for, and not each of its letters. */
const PAUSE_MS = 250

/** Looks like the field, and opens the page that has it. */
export function SearchLink({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <Link
      to="/search"
      className={cn(FIELD, 'text-placeholder focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring', className)}
    >
      <Search aria-hidden className="size-5 shrink-0 text-foreground" />
      <span className="truncate">{t('browse.search')}</span>
    </Link>
  )
}

const page = getRouteApi('/_town/search')

/** The field itself. What is in it stays in the link, so that going back finds it again. */
export function SearchField({ className }: { className?: string }) {
  const { t } = useTranslation()
  const q = page.useSearch({ select: (search) => search.q ?? '' })
  const navigate = useNavigate({ from: '/search' })
  const input = useRef<HTMLInputElement>(null)
  // What is typed and not in the link yet.
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? q

  useEffect(() => {
    if (draft === null) return
    const timer = setTimeout(() => {
      void navigate({ search: (old) => ({ ...old, q: draft || undefined }), replace: true })
    }, PAUSE_MS)
    return () => clearTimeout(timer)
  }, [draft, navigate])
  // The link has it: from here on, the link decides.
  if (draft !== null && draft === q) setDraft(null)

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        // Closes the keyboard of a phone, which covers the results.
        input.current?.blur()
      }}
      className={cn(FIELD, 'border-[1.5px] border-transparent focus-within:border-ring focus-within:bg-card focus-within:ring-3 focus-within:ring-navy-100', className)}
    >
      <Search aria-hidden className="size-5 shrink-0" />
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        autoFocus={q === ''}
        autoComplete="off"
        dir="auto"
        maxLength={60}
        aria-label={t('browse.search')}
        placeholder={t('browse.search')}
        value={text}
        onChange={(event) => setDraft(event.target.value)}
        className="h-full min-w-0 flex-1 bg-transparent text-body outline-hidden placeholder:text-placeholder [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          aria-label={t('browse.clear')}
          onClick={() => {
            setDraft('')
            input.current?.focus()
          }}
          className="-me-2.5 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-sand-200 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X aria-hidden className="size-4" />
        </button>
      )}
    </form>
  )
}
