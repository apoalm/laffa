import type { Section, StoreSummary } from '@laffa/api'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { StoreCard, StoreCardSkeleton } from './store-card'

const GRID = 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5'

type StoreListProps = {
  title: string
  /** Before the title. */
  mark?: ReactNode
  /** Across from the title. */
  end?: ReactNode
  stores: readonly StoreSummary[]
  sectionOf(store: StoreSummary): Section | undefined
  now: number
  /** For screen readers only, where the page says it already. */
  hasPlainTitle?: boolean
  /** One row that scrolls sideways, in the place of a grid. */
  isRow?: boolean
}

export function StoreList({ title, mark, end, stores, sectionOf, now, isRow, hasPlainTitle }: StoreListProps) {
  const id = useId()
  if (stores.length === 0) return null
  const cards = stores.map((store) => <StoreCard key={store.id} store={store} section={sectionOf(store)} now={now} />)
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className={hasPlainTitle ? 'sr-only' : 'flex items-center gap-2'}>
        {mark}
        <h2 id={id} className="text-h3 lg:text-h2">
          {title}
        </h2>
        {end && <span className="ms-auto text-small text-muted-foreground">{end}</span>}
      </div>
      {isRow ? (
        // The row reaches the edge of a phone, so that a card cut in half shows that there is more.
        <div className="-mx-4 flex snap-x snap-proximity scroll-ps-4 gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:scroll-ps-0 lg:gap-5 lg:px-0">
          {cards.map((card) => (
            <div key={card.key} className="w-[78%] shrink-0 snap-start sm:w-[45%] lg:w-[calc((100%-2.5rem)/3)]">
              {card}
            </div>
          ))}
        </div>
      ) : (
        <div className={GRID}>{cards}</div>
      )}
    </section>
  )
}

export function StoreListSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t('common.loading')} className={GRID}>
      <StoreCardSkeleton />
      <StoreCardSkeleton />
      <StoreCardSkeleton />
    </div>
  )
}
