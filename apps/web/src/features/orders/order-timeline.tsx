import type { MyOrder } from '@laffa/api'
import { formatClock, orderSteps, type OrderStep, type PrescriptionStep, quotedOrderSteps } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Timeline } from '@laffa/ui/components/timeline'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Bike, ChefHat, House, type LucideIcon, Package, Send, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { usePrescriptionStep } from '../prescription/step-look'

const ICONS: Record<OrderStep, LucideIcon> = {
  sent: Send, preparing: ChefHat, driver: Bike, pickedUp: Package, delivered: House, rejected: X, cancelled: X, failed: X,
}

export function OrderTimeline({ order }: { order: MyOrder }) {
  const { t } = useTranslation()
  const locale = useLocale()

  const lookOf = usePrescriptionStep()

  function detailOf(step: OrderStep | PrescriptionStep, at: string | null): ReactNode {
    if (!at) return null
    const time = formatClock(at, locale)
    if (step === 'preparing' && order.prepMinutes !== null) return t('order.step.readyIn', { time, count: order.prepMinutes })
    if ((step !== 'driver' && step !== 'courier') || !order.driver) return time
    return (
      <>
        <bdi>{order.driver.name}</bdi> · {time}
      </>
    )
  }

  const steps = orderSteps(order.status, order.history)
  return (
    <Card>
      <Timeline
        label={t('order.title')}
        steps={
          order.prescription
            ? quotedOrderSteps(steps, order.prescription).map(({ step, state, at }) => ({ key: step, ...lookOf(step), detail: detailOf(step, at), state }))
            : steps.map(({ step, state, at }) => ({ key: step, icon: ICONS[step], title: t(`order.step.${step}`), detail: detailOf(step, at), state }))
        }
      />
    </Card>
  )
}
