import type { MyOrder } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { Link } from '@tanstack/react-router'
import { Headset, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { SendAgainLink } from '../prescription/send-again'
import { canOrderAgain, canSendAgain } from './order-row'
import { SupportLink, useSupportPhone } from './support-link'
import { useOrderAgain } from './use-order-again'

/** Alone at the bottom. Without a number there is no bar either. */
const SupportBar = () =>
  useSupportPhone() && (
    <BottomBar>
      <SupportLink />
    </BottomBar>
  )

type OrderActionsProps = {
  order: MyOrder
  onCancel(): void
  /** Undefined until the database has said it, for an order that arrived. */
  canComplain: boolean | undefined
  isWide: boolean
}

/** What the customer can do now. */
export function OrderActions({ order, onCancel, canComplain, isWide }: OrderActionsProps) {
  const { t } = useTranslation()
  const again = useOrderAgain()
  if (order.status === 'pending') {
    return (
      <BottomBar className="gap-0 text-center">
        <Button type="button" variant="ghost" block onClick={onCancel} className="text-danger">
          <X aria-hidden />
          {t('order.cancel')}
        </Button>
        <p className="text-hint text-muted-foreground">{t('order.cancelHint')}</p>
      </BottomBar>
    )
  }
  if (order.status === 'rejected') {
    return (
      <BottomBar>
        <Button asChild block>
          <Link to="/">{t('order.otherStore')}</Link>
        </Button>
      </BottomBar>
    )
  }
  if (order.status === 'delivered') {
    if (canComplain === undefined) return null
    if (!canComplain) return <SupportBar />
    return (
      <BottomBar>
        <Button asChild variant="outline" block>
          <Link
            to="/orders/$orderId/problem"
            params={{ orderId: order.id }}
            state={{ isReportOpenedHere: true }}
            // The dialog of a wide screen stands over the page as it is.
            resetScroll={!isWide}
          >
            <Headset aria-hidden />
            {t('complaint.ask')}
          </Link>
        </Button>
      </BottomBar>
    )
  }
  if (order.status === 'failed' || (order.status === 'cancelled' && !order.isCancelledByMe)) return <SupportBar />
  if (order.status !== 'cancelled') return null
  return (
    <BottomBar className="gap-1">
      {canOrderAgain(order) && (
        <Button type="button" block loading={again.isPending} onClick={() => again.mutate(order)}>
          {t('order.again')}
        </Button>
      )}
      {canSendAgain(order) && <SendAgainLink prescription={order} block />}
      <Button asChild variant="ghost" block>
        <Link to="/">{t('common.home')}</Link>
      </Button>
    </BottomBar>
  )
}
