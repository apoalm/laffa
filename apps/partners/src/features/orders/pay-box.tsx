import { formatPrice } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'

/** The cash of the next step, if there is any. */
export function PayBox({ title, hint, cents }: { title: string; hint: string; cents?: number }) {
  const locale = useLocale()
  return (
    <div data-pay className="flex shrink-0 items-center justify-between gap-3 rounded-xl bg-navy-800 px-4 py-3 text-white">
      <div className="min-w-0">
        <p className="font-extrabold">{title}</p>
        <p className="text-hint">{hint}</p>
      </div>
      {cents !== undefined && <p className="shrink-0 text-h3 text-yellow-300">{formatPrice(cents, locale)}</p>}
    </div>
  )
}
