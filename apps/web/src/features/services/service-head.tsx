import type { MyService, MyServiceSummary } from '@laffa/api'
import { isVisitOver } from '@laffa/shared'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { cn } from '@laffa/ui/lib/utils'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { Ban, Calendar, Check, CircleX, Clock, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

/** After this long, the page stops sounding as if somebody accepts at any moment. The admins have a limit of their own. */
const SLOW = 15 * 60_000

/** When the search began that still goes on: again, if the craftsman could not come. */
export const searchSince = (service: MyService) => service.history.findLast(({ status }) => status === 'pending')?.at ?? service.createdAt
export const isSlow = (service: MyService, now: number) => service.status === 'pending' && now - Date.parse(searchSince(service)) >= SLOW

/** Nobody took it in the hours that were chosen, and nobody is offered it any more. */
export const hasPassed = (service: Pick<MyServiceSummary, 'status' | 'on' | 'period'>, now: number) => service.status === 'pending' && isVisitOver(service, now)

function Head({ picture, title, body }: { picture: ReactNode; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center gap-1 py-4 text-center">
      <span aria-hidden className="mb-2">
        {picture}
      </span>
      <h2 className="text-h2">{title}</h2>
      <p className="max-w-80 text-option text-muted-foreground">{body}</p>
    </div>
  )
}

const Circle = ({ icon: Icon, className }: { icon: LucideIcon; className: string }) => (
  <span className={cn('flex size-16 items-center justify-center rounded-full', className)}>
    <Icon className="size-7" />
  </span>
)

/** Where a request stands that has nobody to show, or not any more. */
export function ServiceHead({ service, now }: { service: MyService; now: number }) {
  const { t } = useTranslation()
  const sand = 'bg-sand-200 text-sand-800'
  if (hasPassed(service, now)) return <Head picture={<Circle icon={Clock} className={sand} />} title={t('service.head.passed')} body={t('service.head.passedBody')} />
  if (service.status === 'pending') {
    // Whoever opens the page later wants to know where their craftsman is.
    const state = service.wasReleased ? 'again' : isSlow(service, now) ? 'slow' : 'pending'
    return (
      <Head
        picture={
          <span className="flex size-26 items-center justify-center rounded-full bg-purple-100">
            <SectionTile color="purple" icon={service.trade.icon} />
          </span>
        }
        title={t(`service.head.${state}`)}
        body={t(`service.head.${state}Body`)}
      />
    )
  }
  if (service.status === 'completed') {
    return <Head picture={<Circle icon={Check} className="bg-teal-500 text-white ring-6 ring-teal-100" />} title={t('service.head.completed')} body={t('service.head.completedBody')} />
  }
  if (service.status === 'rejected_after_quote') {
    return <Head picture={<Circle icon={CircleX} className={sand} />} title={t('service.head.declined')} body={t('service.head.declinedBody')} />
  }
  return (
    <Head
      picture={<Circle icon={Ban} className={sand} />}
      title={t('service.head.cancelled')}
      body={t(service.isCancelledByMe ? 'service.head.cancelledByMe' : 'service.head.cancelledByLaffa')}
    />
  )
}

/** Somebody accepted, and comes to have a look. */
export function ComingBox({ service, now }: { service: MyService; now: number }) {
  const { t } = useTranslation()
  const { words } = useWhen()
  return (
    <div className="flex gap-3 rounded-xl bg-purple-50 p-4 text-purple-900">
      <Calendar aria-hidden className="mt-0.5 size-5 shrink-0 text-purple-600" />
      <div className="min-w-0">
        <h2 className="text-option font-extrabold">{service.timing === 'now' ? t('service.head.comingNow') : t('service.head.coming', { when: words(service, now) })}</h2>
        <p className="text-small">{t('service.head.comingBody')}</p>
      </div>
    </div>
  )
}
