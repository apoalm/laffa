import { PARTNER_TABS, type PartnerTab, waitingCountQuery } from '@laffa/api'
import { formatNumber } from '@laffa/shared'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Split } from '../../dashboard/split'
import { PartnerList } from './partner-list'

/** Everybody who asked to work with Laffa. `detail` is the one that is open, if any. */
export function PartnersPage({ tab, detail }: { tab: PartnerTab; detail: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const { data: waiting } = useQuery(waitingCountQuery(useSupabase()))
  const options = PARTNER_TABS.map((value) => {
    const label = t(`admin.partners.tabs.${value}`)
    return { value, label: value === 'waiting' && waiting ? `${label} ${formatNumber(waiting, locale)}` : label }
  })
  return (
    <Split
      title={t('admin.nav.partners')}
      toolbar={
        <ChoiceRow
          look="chips"
          label={t('admin.nav.partners')}
          value={tab}
          options={options}
          onChange={(next) => void navigate({ to: '/admin/partners', search: { tab: next }, replace: true })}
          // The chips scroll to the edge of a phone.
          className="shrink-0 max-lg:-mx-5 max-lg:px-5"
        />
      }
      list={<PartnerList key={tab} tab={tab} />}
      detail={detail}
      empty={waiting === 0 && tab === 'waiting' ? undefined : t('admin.partners.pick')}
    />
  )
}
