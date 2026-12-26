import { toLatinDigits } from '@laffa/shared'
import { Input } from '@laffa/ui/components/input'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

/** So that a number is asked for, and not each of its digits. */
const PAUSE_MS = 250
/** More digits than any order will have. */
const MAX_DIGITS = 12

type NumberSearchProps = {
  number: number | undefined
  /** What else is chosen on the page. When it changes, somebody pressed something, and that counts more than half a number. */
  place: string
  onChange(number: number | undefined): void
}

/** Finds one order. The number is in the address, a moment behind the typing. */
export function NumberSearch({ number, place, onChange }: NumberSearchProps) {
  const { t } = useTranslation()
  // What is typed and not in the address yet.
  const [draft, setDraft] = useState<string | null>(null)
  const [lastPlace, setLastPlace] = useState(place)
  if (place !== lastPlace) {
    setLastPlace(place)
    setDraft(null)
  }
  const known = number === undefined ? '' : String(number)

  useEffect(() => {
    if (draft === null) return
    const timer = setTimeout(() => {
      onChange(Number(draft) || undefined)
      setDraft(null)
    }, PAUSE_MS)
    return () => clearTimeout(timer)
  }, [draft, onChange])

  return (
    <div className="relative shrink-0 lg:w-75">
      <Search aria-hidden className="pointer-events-none absolute inset-y-0 start-4 my-auto size-5 text-muted-foreground" />
      <Input
        type="search"
        inputMode="numeric"
        aria-label={t('admin.orders.search')}
        placeholder={t('admin.orders.search')}
        autoComplete="off"
        value={draft ?? known}
        onChange={(event) => setDraft(toLatinDigits(event.target.value).replace(/\D/g, '').slice(0, MAX_DIGITS))}
        className="ps-12"
      />
    </div>
  )
}
