import { formatPrice } from '@laffa/shared'
import { cn } from '@laffa/ui/lib/utils'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useLocale } from '../locale/use-locale'

type BalanceCardProps = {
  /** Below zero, the owner owes it to Laffa. */
  cents: number
  hint?: string
  /** For somebody who looks at the wallet of another person. */
  labels?: { has: string; owes: string }
  action?: ReactNode
}

export function BalanceCard({ cents, hint, labels, action }: BalanceCardProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const owes = cents < 0
  const { has = t('wallet.balance'), owes: owed = t('wallet.owed') } = labels ?? {}
  return (
    <section data-balance className="flex shrink-0 flex-col gap-1 rounded-xl bg-navy-800 p-4 text-white">
      <h2 className="text-small font-normal text-navy-100">{owes ? owed : has}</h2>
      <p className={cn('text-display', owes ? 'text-red-200' : 'text-yellow-300')}>{formatPrice(Math.abs(cents), locale)}</p>
      {hint && <p className="text-small text-navy-100">{hint}</p>}
      {action && <div className="mt-3 flex flex-col">{action}</div>}
    </section>
  )
}
