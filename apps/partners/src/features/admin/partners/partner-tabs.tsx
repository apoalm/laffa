import type { ChatFilter, Partner } from '@laffa/api'
import { Tabs } from '@laffa/ui/components/tabs'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { partnerName } from './partner-detail'
import { PartnerReviews } from './partner-reviews'
import { PharmacyChats } from './pharmacy-chats'

export type PartnerView = 'details' | 'reviews' | 'chats'
/** What is shown of an approved partner. It is in the link. */
export type PartnerViews = { shown: PartnerView; filter: ChatFilter; onShow(view: PartnerView): void; onFilter(filter: ChatFilter): void }

/** Nobody rates a driver in public, and only pharmacies have chats. */
export const viewsOf = ({ store, craftsman }: Partner): PartnerView[] => [
  'details', ...(store || craftsman ? (['reviews'] as const) : []), ...(store?.takesPrescriptions ? (['chats'] as const) : []),
]
export const shownOf = (partner: Partner, { shown }: PartnerViews): PartnerView => (viewsOf(partner).includes(shown) ? shown : 'details')

const LABELS = { details: 'admin.partners.details', reviews: 'reviews.title', chats: 'admin.partners.chats.tab' } as const

/** The parts of an approved partner. `children` are the details. */
export function PartnerTabs({ partner, views, children }: { partner: Partner; views: PartnerViews; children: ReactNode }) {
  const { t } = useTranslation()
  const tabs = viewsOf(partner)
  const shown = shownOf(partner, views)
  const { store } = partner
  const content = (
    <>
      {shown === 'chats' && store && <PharmacyChats storeId={store.id} filter={views.filter} onFilter={views.onFilter} />}
      {shown === 'reviews' && <PartnerReviews kind={store ? 'store' : 'craftsman'} id={store?.id ?? partner.id} />}
      {/* They stay, or a look at something else would lose what was typed. */}
      <div hidden={shown !== 'details'} className={shown === 'details' ? 'contents' : undefined}>
        {children}
      </div>
    </>
  )
  if (tabs.length === 1) return content
  return (
    <Tabs
      isEven
      label={partnerName(partner)}
      value={shown}
      tabs={tabs.map((value) => ({ value, label: t(LABELS[value]) }))}
      onChange={views.onShow}
      className="flex flex-col gap-4 pt-4"
    >
      {content}
    </Tabs>
  )
}
