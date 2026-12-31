import type { DayPeriod, ServiceTiming } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Calendar, Zap } from 'lucide-react'

import { useWhen } from '../lib/use-when'

type WhenBadgeProps = { when: { timing: ServiceTiming; on: string | null; period: DayPeriod | null; closedAt?: string | null }; now: number }

/** Whether somebody needs a craftsman now, or on which day. */
export function WhenBadge({ when, now }: WhenBadgeProps) {
  const { short } = useWhen()
  const isUrgent = when.timing === 'now' && !when.closedAt
  const Icon = isUrgent ? Zap : Calendar
  return (
    <Badge variant={isUrgent ? 'urgent' : 'new'}>
      <Icon aria-hidden />
      {short(when, now)}
    </Badge>
  )
}
