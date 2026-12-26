import { reorder, type Section, SECTIONS_KEY, sectionsQuery, type Trade, TRADES_KEY, tradesQuery } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { OrderButtons } from '../../dashboard/order-buttons'
import { Split } from '../../dashboard/split'
import { useReorder } from '../../dashboard/use-reorder'
import { TradeTile } from './trade-tile'

type ListName = 'sections' | 'trades'

const linkTo = (list: ListName, id: string) =>
  list === 'sections'
    ? ({ to: '/admin/sections/$sectionId', params: { sectionId: id } } as const)
    : ({ to: '/admin/trades/$tradeId', params: { tradeId: id } } as const)

function CatalogList({ list, items }: { list: ListName; items: readonly (Section | Trade)[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const move = useReorder<number>(list, list === 'sections' ? SECTIONS_KEY : TRADES_KEY, (ids) => reorder(client, list, ids))
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item, index) => {
        const name = nameIn(locale, item)
        return (
          <li
            key={item.id}
            className="flex items-center rounded-xl border-2 border-transparent bg-card pe-1 shadow-sm has-[[aria-current=page]]:border-navy-800"
          >
            <Link
              {...linkTo(list, String(item.id))}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2.5 focus-visible:outline-2 focus-visible:outline-ring"
            >
              {'color' in item ? <SectionTile size="sm" color={item.color} icon={item.icon} /> : <TradeTile icon={item.icon} />}
              <span className="min-w-0 font-extrabold wrap-anywhere">
                <bdi>{name}</bdi>
              </span>{' '}
              {!item.isActive && <Badge variant="closed">{t('admin.sections.hidden')}</Badge>}
            </Link>
            <OrderButtons name={name} index={index} count={items.length} onMove={(step) => move(item.id, step)} />
          </li>
        )
      })}
    </ul>
  )
}

/** The sections of the home page, or the trades of craftsmen. `detail` is the one that is open, if any. */
export function CatalogPage({ list, detail }: { list: ListName; detail: ReactNode }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const client = useSupabase()
  const sections = useQuery({ ...sectionsQuery(client), enabled: list === 'sections' })
  const trades = useQuery({ ...tradesQuery(client), enabled: list === 'trades' })
  const query = list === 'sections' ? sections : trades

  const add = linkTo(list, 'new')
  const addLabel = t(list === 'sections' ? 'admin.sections.addSection' : 'admin.sections.addTrade')
  return (
    <Split
      title={t('admin.nav.sections')}
      onBack={() => void navigate({ to: '/admin/more' })}
      action={
        isWide && (
          <Button variant="secondary" onClick={() => void navigate(add)}>
            <Plus aria-hidden />
            {addLabel}
          </Button>
        )
      }
      headerAction={
        <Button variant="ghost" size="icon" aria-label={addLabel} onClick={() => void navigate(add)}>
          <Plus aria-hidden />
        </Button>
      }
      toolbar={
        <ChoiceRow
          look="chips"
          label={t('admin.nav.sections')}
          value={list}
          options={(['sections', 'trades'] as const).map((value) => ({ value, label: t(`admin.sections.${value}`) }))}
          onChange={(next) => void navigate({ to: next === 'sections' ? '/admin/sections' : '/admin/trades', replace: true })}
          className="shrink-0"
        />
      }
      list={
        query.data ? (
          <CatalogList key={list} list={list} items={query.data} />
        ) : query.isError ? (
          <LoadFailed error={query.error} isRetrying={query.isFetching} onRetry={() => void query.refetch()} />
        ) : (
          <Loading />
        )
      }
      // Next to the list, it would only say once more that nothing has loaded.
      detail={isWide && !query.data ? null : detail}
      empty={query.data && t('admin.sections.pick')}
    />
  )
}
