import type { PrescriptionStep } from '@laffa/shared'
import { Banknote, Bike, ChefHat, Clock, Eye, House, type LucideIcon, Send, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const ICONS: Record<PrescriptionStep, LucideIcon> = {
  sent: Send, reviewing: Eye, reviewed: Banknote, quote: Banknote, accepted: Banknote, preparing: ChefHat, courier: Bike, delivered: House, rejected: X, declined: X,
  cancelled: X, failed: X, expired: Clock, abandoned: Clock,
}

/** What a step of a prescription looks like, before it is an order and after. */
export function usePrescriptionStep() {
  const { t } = useTranslation()
  return (step: PrescriptionStep, state?: string) => ({
    icon: ICONS[step],
    title: t(step === 'quote' && state === 'now' ? 'rx.step.waiting' : step === 'delivered' || step === 'cancelled' || step === 'failed' ? `order.step.${step}` : `rx.step.${step}`),
  })
}
