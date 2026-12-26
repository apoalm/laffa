import type { Coupon } from '@laffa/api'
import { couponText, formatDay, formatPrice } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Sheet } from '@laffa/ui/components/sheet'
import { toast } from '@laffa/ui/components/toaster'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cartActions } from '../cart/cart-store'

/** A coupon from a banner: its code, and what it takes to use it. */
export function CouponSheet({ coupon, now, onClose }: { coupon: Coupon; now: number; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const terms = [
    [t('coupon.sheet.min'), coupon.min_order_cents > 0 && formatPrice(coupon.min_order_cents, locale)],
    // It ends at midnight, which is the day after its last one.
    [t('coupon.sheet.until'), coupon.ends_at && formatDay(new Date(Date.parse(coupon.ends_at) - 1).toISOString(), now, locale)],
    [t('coupon.sheet.uses'), t('coupon.sheet.usesValue', { count: coupon.max_uses_per_customer })],
  ] as const

  async function copy() {
    try {
      await navigator.clipboard.writeText(coupon.code)
      toast.success(t('account.invite.copied'))
    } catch {
      toast.error(t('account.invite.copyFailed'))
    }
  }

  return (
    <Sheet open onOpenChange={onClose} title={couponText(t, locale, coupon)} closeLabel={t('common.close')}>
      <p className="rounded-xl border border-dashed border-teal-500 bg-teal-50 p-4 text-center text-h2 text-teal-700 wrap-anywhere">
        <bdi dir="ltr">{coupon.code}</bdi>
      </p>
      <dl className="divide-y divide-sand-200">
        {terms.map(
          ([name, value]) =>
            value && (
              <div key={name} className="flex justify-between gap-3 py-3 text-small">
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="text-end font-extrabold">{value}</dd>
              </div>
            ),
        )}
      </dl>
      {coupon.first_order_only && <p className="text-small font-extrabold">{t('coupon.sheet.first')}</p>}
      <div className="flex flex-col gap-1">
        <Button
          type="button"
          block
          onClick={() => {
            cartActions.setCoupon(coupon.code)
            toast.success(t('coupon.sheet.saved'))
            onClose()
          }}
        >
          {t('coupon.sheet.use')}
        </Button>
        <Button type="button" variant="ghost" block onClick={() => void copy()}>
          <Copy aria-hidden />
          {t('coupon.sheet.copy')}
        </Button>
      </div>
    </Sheet>
  )
}
