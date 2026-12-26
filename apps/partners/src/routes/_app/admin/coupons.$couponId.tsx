import { createFileRoute } from '@tanstack/react-router'

import { CouponDetail } from '../../../features/admin/coupons/coupon-form'

export const Route = createFileRoute('/_app/admin/coupons/$couponId')({ component: OneCoupon })

function OneCoupon() {
  const { couponId } = Route.useParams()
  return <CouponDetail key={couponId} id={couponId} />
}
