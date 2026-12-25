import type { PartnerRole } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { cn } from '@laffa/ui/lib/utils'
import { Bike, type LucideIcon, Store, Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const LOOKS: Record<PartnerRole, { icon: LucideIcon; tone: string; badge: 'rx' | 'open' | 'new' }> = {
  merchant: { icon: Store, tone: 'bg-orange-50 text-orange-600', badge: 'rx' },
  driver: { icon: Bike, tone: 'bg-teal-50 text-teal-600', badge: 'open' },
  craftsman: { icon: Wrench, tone: 'bg-purple-50 text-purple-600', badge: 'new' },
}

export function RoleIcon({ role }: { role: PartnerRole }) {
  const { icon: Icon, tone } = LOOKS[role]
  return (
    <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', tone)}>
      <Icon aria-hidden className="size-5" />
    </span>
  )
}

export function RoleBadge({ role }: { role: PartnerRole }) {
  const { t } = useTranslation()
  return <Badge variant={LOOKS[role].badge}>{t(`common.role.${role}`)}</Badge>
}
