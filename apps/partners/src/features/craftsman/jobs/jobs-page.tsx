import { pastCraftJobsQuery } from '@laffa/api'
import { formatNumber } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ClipboardCheck } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Split } from '../../dashboard/split'
import { OffersList } from '../offers/offers-list'
import { useCraftShift } from '../shift/shift'
import { CraftPushCard, CraftShiftCard } from '../shift/shift-parts'
import { JobRow } from './job-row'
import { CRAFT_TABS, type CraftTab } from './job-state'

const Nothing = ({ title }: { title: string }) => (
  <div className="py-8">
    <EmptyState icon={ClipboardCheck} title={title} />
  </div>
)

function MyJobs() {
  const { t } = useTranslation()
  const { jobs } = useCraftShift()
  if (jobs.length === 0) return <Nothing title={t('craftsman.job.emptyMine')} />
  return (
    <ul className="flex flex-col gap-3">
      {jobs.map((job) => (
        <JobRow key={job.id} job={job} tab="mine" />
      ))}
    </ul>
  )
}

function PastJobs() {
  const { t } = useTranslation()
  const { userId } = useCraftShift()
  const past = useInfiniteQuery(pastCraftJobsQuery(useSupabase(), userId))
  if (!past.data) {
    if (!past.isError) return <Loading />
    return <LoadFailed error={past.error} isRetrying={past.isFetching} onRetry={() => void past.refetch()} />
  }
  const jobs = past.data.pages.flat()
  if (jobs.length === 0) return <Nothing title={t('craftsman.job.emptyDone')} />
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {jobs.map((job) => (
          <JobRow key={job.id} job={job} tab="done" />
        ))}
      </ul>
      {past.hasNextPage && (
        <Button variant="outline" block loading={past.isFetchingNextPage} onClick={() => void past.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  )
}

/** The requests to take, those in hand and those that are over. `detail` is the one that is open, if any. */
export function CraftJobsPage({ tab: asked, detail }: { tab: CraftTab | undefined; detail: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const { offers = [], jobs } = useCraftShift()
  // Decided once: a request that comes later must not take the list away under a thumb.
  const [first] = useState<CraftTab>(jobs.length > 0 ? 'mine' : 'available')
  const wanted = asked ?? first
  // What can be taken does not open: its card says it all.
  const tab = detail && wanted === 'available' ? 'mine' : wanted
  const counts = { available: offers.length, mine: jobs.length, done: 0 }
  const options = CRAFT_TABS.map((value) => {
    const label = t(`craftsman.offers.tabs.${value}`)
    return { value, label: counts[value] > 0 ? `${label} ${formatNumber(counts[value], locale)}` : label }
  })
  return (
    <Split
      title={t('craftsman.nav.requests')}
      toolbar={
        <>
          <CraftShiftCard />
          <CraftPushCard />
          <ChoiceRow
            look="chips"
            label={t('craftsman.nav.requests')}
            value={tab}
            options={options}
            onChange={(next) => void navigate({ to: '/craftsman/requests', search: { tab: next }, replace: true })}
            className="shrink-0 max-lg:-mx-5 max-lg:px-5"
          />
        </>
      }
      list={tab === 'available' ? <OffersList /> : tab === 'mine' ? <MyJobs /> : <PastJobs />}
      isListWide={tab === 'available'}
      detail={detail}
      empty={tab === 'done' || jobs.length > 0 ? t('craftsman.job.pick') : undefined}
    />
  )
}
