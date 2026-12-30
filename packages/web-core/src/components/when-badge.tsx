import type { DayPeriod, ServiceTiming } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Calendar, Zap } from 'lucide-react'

import { useWhen } from '../lib/use-when'

/** Whether somebody needs a craftsman now, or on which day. */
export function WhenBadge({ when, now }: { when: { timing: ServiceTiming; on: string | null; period: DayPeriod | null }; now: number }) {
  const { short } = useWhen()
  const Icon = when.timing === 'now' ? Zap : Calendar
  return (
    <Badge variant={when.timing === 'now' ? 'urgent' : 'new'}>
      <Icon aria-hidden />
      {short(when, now)}
    </Badge>
  )
}
