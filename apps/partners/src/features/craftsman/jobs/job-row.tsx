import type { CraftJobSummary } from '@laffa/api'
import { formatPrice, formatShortDay, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { type CraftTab, jobState, useRequestName } from './job-state'

const AMOUNTS = { quoted: 'price', approved: 'collect', completed: 'collected' } as const

export function JobRow({ job, tab }: { job: CraftJobSummary; tab: CraftTab }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { short } = useWhen()
  const nameOf = useRequestName()
  const { name, look } = jobState(job)
  const amount = job.status in AMOUNTS ? AMOUNTS[job.status as keyof typeof AMOUNTS] : null
  return (
    <li className="rounded-xl border-2 border-transparent bg-card shadow-sm has-[[aria-current=page]]:border-navy-800">
      <Link
        to="/craftsman/requests/$requestId"
        params={{ requestId: job.id }}
        search={{ tab }}
        activeOptions={{ includeSearch: false }}
        className="block rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="flex min-w-0 items-center gap-2 font-extrabold">
            <SectionTile size="xs" color="purple" icon={job.trade.icon ?? 'wrench'} />
            <span className="min-w-0 wrap-anywhere">{nameOf(job)}</span>
          </span>{' '}
          <Badge variant={look}>{t(`craftsman.job.state.${name}`)}</Badge>
        </span>{' '}
        <span className="mt-1 block text-hint text-muted-foreground wrap-anywhere">
          {/* The day that it is over matters more by then than the one that was planned. */}
          {nameIn(locale, job.zone)} · {job.closedAt ? formatShortDay(job.closedAt, now, locale) : short(job, now)}
        </span>{' '}
        {amount && job.quoteCents !== null && (
          <span className="flex flex-wrap items-center justify-between gap-x-2">
            <span className="text-small text-muted-foreground">{t(`craftsman.job.${amount}`)}</span>{' '}
            <span className="font-extrabold">{formatPrice(job.quoteCents, locale)}</span>
          </span>
        )}
      </Link>
    </li>
  )
}
