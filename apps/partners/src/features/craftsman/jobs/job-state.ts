import type { CraftJobSummary } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

export const CRAFT_TABS = ['available', 'mine', 'done'] as const
export type CraftTab = (typeof CRAFT_TABS)[number]

type Job = Pick<CraftJobSummary, 'status' | 'isCancelledByCustomer'>
type State = { name: 'accepted' | 'quoted' | 'approved' | 'completed' | 'rejected_after_quote' | 'cancelledByCustomer' | 'cancelledByLaffa'; look: 'paused' | 'open' | 'new' | 'closed' }

/** Where a request stands for its craftsman. */
export function jobState({ status, isCancelledByCustomer }: Job): State {
  switch (status) {
    case 'cancelled':
      return { name: isCancelledByCustomer ? 'cancelledByCustomer' : 'cancelledByLaffa', look: 'closed' }
    case 'rejected_after_quote':
      return { name: status, look: 'closed' }
    case 'completed':
      return { name: status, look: 'new' }
    case 'approved':
      return { name: status, look: 'open' }
    case 'quoted':
      return { name: status, look: 'paused' }
    default:
      return { name: 'accepted', look: 'paused' }
  }
}

/** The texts about a request that ended without work, or null for any other. */
export function endedText({ status, isCancelledByCustomer }: Job): 'declined' | 'cancelled' | 'cancelledByLaffa' | null {
  if (status === 'rejected_after_quote') return 'declined'
  if (status === 'cancelled') return isCancelledByCustomer ? 'cancelled' : 'cancelledByLaffa'
  return null
}

/** What a request is called: its trade and its number. */
export function useRequestName() {
  const { t } = useTranslation()
  const locale = useLocale()
  // The number stays in one piece in a line that runs from right to left.
  return ({ trade, number }: Pick<CraftJobSummary, 'trade' | 'number'>) => t('craft.requestOf', { trade: nameIn(locale, trade), number: `\u2066#${number}\u2069` })
}
