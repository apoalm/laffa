import { statusOf, type StoreSummary } from '@laffa/api'
import { minutesUntilOpen, opensText } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Moon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** When the first of some closed stores opens, or null if none says. */
export function useFirstOpening(stores: readonly StoreSummary[], now: number): string | null {
  const { t } = useTranslation()
  const locale = useLocale()
  const next = stores
    .map((store) => statusOf(store, now))
    .flatMap((status) => {
      const wait = minutesUntilOpen(status, now)
      return wait === null ? [] : [{ status, wait }]
    })
    .sort((a, b) => a.wait - b.wait)[0]
  const time = next && opensText(t, next.status, now, locale)
  return time ? t('browse.firstOpens', { time }) : null
}

/** Stores close at night, and the menus stay open. */
export function AllClosed({ title, stores, now, children }: { title: string; stores: readonly StoreSummary[]; now: number; children?: string }) {
  const opening = useFirstOpening(stores, now)
  return (
    <div role="note" className="flex gap-2.5 rounded-xl bg-navy-800 px-4 py-2.5 text-small text-white">
      <Moon aria-hidden className="mt-0.5 size-4.5 shrink-0 text-yellow-300" />
      <p className="min-w-0">
        <span className="font-extrabold">{title}</span>
        {opening && <span className="before:mx-1.5 before:content-['·']">{opening}</span>}
        {children && <span className="block">{children}</span>}
      </p>
    </div>
  )
}
