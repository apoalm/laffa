import { waitingTopupsQuery } from '@laffa/api'
import { type AppRole, formatNumber, type PartnerRole } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { type LinkProps, Link, useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { RoleBadge } from '../partners/role'

const TABS = [
  { tab: 'topups', to: '/admin/money/topups' },
  { tab: 'wallets', to: '/admin/money/wallets' },
  { tab: 'statements', to: '/admin/money/statements' },
] as const
export type MoneyTab = (typeof TABS)[number]['tab']

/** The parts of the money. Each is a page of its own. */
export function MoneyTabs({ tab }: { tab: MoneyTab }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const { data: waiting = 0 } = useQuery(waitingTopupsQuery(useSupabase()))
  return (
    <ChoiceRow
      look="chips"
      label={t('admin.nav.money')}
      value={tab}
      options={TABS.map(({ tab: value }) => {
        const label = t(`admin.money.tabs.${value}`)
        return { value, label: value === 'topups' && waiting > 0 ? `${label} ${formatNumber(waiting, locale)}` : label }
      })}
      onChange={(next) => void navigate({ to: TABS.find((one) => one.tab === next)!.to, replace: true })}
      className="shrink-0 max-lg:-mx-5 max-lg:px-5"
    />
  )
}

/** What somebody is for Laffa, in words. */
export function useRoleText() {
  const { t } = useTranslation()
  return (role: AppRole) => (role === 'customer' || role === 'admin' ? t('admin.money.role.customer') : t(`common.role.${role}`))
}

export function OwnerBadge({ role }: { role: AppRole }) {
  const roleText = useRoleText()
  if (role === 'customer' || role === 'admin') return <Badge variant="closed">{roleText(role)}</Badge>
  return <RoleBadge role={role satisfies PartnerRole} />
}

type MoneyRowProps = Pick<LinkProps, 'to' | 'params' | 'search'> & { name: string; amount: ReactNode; lines: readonly string[]; note?: ReactNode }

/** Somebody and an amount, in a list. */
export function MoneyRow({ name, amount, lines, note, ...link }: MoneyRowProps) {
  return (
    <li className="rounded-xl border-2 border-transparent bg-card shadow-sm has-[[aria-current=page]]:border-navy-800">
      <Link
        {...link}
        data-money
        activeOptions={{ includeSearch: false }}
        className="block rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 font-extrabold wrap-anywhere">
            <bdi>{name}</bdi>
          </span>{' '}
          <span className="shrink-0 font-extrabold">{amount}</span>
        </span>{' '}
        {lines.map((line) => (
          <span key={line} className="block text-hint text-muted-foreground">
            {line}{' '}
          </span>
        ))}
        {note && <span className="block text-hint text-muted-foreground">{note}</span>}
      </Link>
    </li>
  )
}
