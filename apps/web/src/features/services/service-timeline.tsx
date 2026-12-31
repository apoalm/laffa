import type { MyService } from '@laffa/api'
import { cairoDaysAgo, formatClock, formatDateTime, formatPrice, type ServiceStep, serviceSteps, timeAgo } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Timeline } from '@laffa/ui/components/timeline'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Banknote, Check, type LucideIcon, Search, User, Wrench } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { isSlow, searchSince } from './service-head'
import { useRequestName } from './service-text'

const ICONS: Record<ServiceStep, LucideIcon> = { search: Search, accepted: User, quote: Banknote, work: Wrench, done: Check }

export function ServiceTimeline({ service, now }: { service: MyService; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const nameOf = useRequestName()

  function detailOf(step: ServiceStep, at: string | null): ReactNode {
    if (step === 'search') {
      const ago = isSlow(service, now) ? timeAgo(searchSince(service), now) : null
      return ago && t(`ago.${ago.unit}`, { count: ago.count })
    }
    if (!at) return null
    if (step === 'quote') return service.quoteCents !== null && formatPrice(service.quoteCents, locale)
    // A job may take days.
    const time = cairoDaysAgo(at, now) === 0 ? formatClock(at, locale) : formatDateTime(at, locale)
    if (step !== 'accepted' || !service.craftsman) return time
    return (
      <>
        <bdi>{service.craftsman.name}</bdi> · {time}
      </>
    )
  }

  return (
    <Card>
      <Timeline
        label={nameOf(service)}
        steps={serviceSteps(service.status, service.history).map(({ step, state, at }) => ({
          key: step, icon: ICONS[step], title: t(`service.step.${step}`), detail: detailOf(step, at), state,
        }))}
      />
    </Card>
  )
}
