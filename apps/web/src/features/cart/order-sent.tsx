import { sentOrderQuery } from '@laffa/api'
import { formatPrice, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { cartStoreName } from '../../lib/names'
import { useAddressText } from '../address/address-text'
import { ShopShell } from '../shell/shop-shell'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-3 text-small">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-end font-extrabold wrap-anywhere">{children}</dd>
    </div>
  )
}

/** Right after the order. What it says comes from the order itself, which may be an earlier one whose answer got lost. */
export function OrderSent({ orderId }: { orderId: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { labelOf } = useAddressText()
  const { data: order, isPending } = useQuery(sentOrderQuery(useSupabase(), orderId))
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // The page is another one now, under the same address.
    window.scrollTo(0, 0)
    title.current?.focus({ preventScroll: true })
  }, [])
  return (
    <ShopShell header={null} hasNav={false} hasCart={false} className="flex flex-col">
      <div className="mx-auto flex w-full max-w-120 flex-1 flex-col items-center gap-3 pt-12 text-center">
        <span className="mb-4 flex size-32 items-center justify-center rounded-full bg-teal-50">
          <span className="flex size-24 items-center justify-center rounded-full bg-teal-600 text-white">
            <Check aria-hidden className="size-10" />
          </span>
        </span>
        <h1 ref={title} tabIndex={-1} className="text-h2 outline-hidden">
          {t('order.sentTitle')}
        </h1>
        {isPending && <Loading rows={1} />}
        {order && (
          <>
            <p className="max-w-70 text-option text-muted-foreground">{t('order.sentBody', { store: cartStoreName(locale, order) })}</p>
            <Card className="mt-3 w-full py-1">
              <dl className="divide-y divide-sand-200">
                <Row label={t('order.number')}>
                  <bdi dir="ltr">{`#${order.number}`}</bdi>
                </Row>
                {order.addressLabel && (
                  <Row label={t('address.deliverTo')}>
                    <bdi>{labelOf(order.addressLabel)}</bdi>
                    {` · ${nameIn(locale, order.zone)}`}
                  </Row>
                )}
                {order.cashCents !== null && <Row label={t('cart.payment')}>{order.cashCents === 0 ? t('order.payNothing') : t('order.payLine', { price: formatPrice(order.cashCents, locale) })}</Row>}
              </dl>
            </Card>
          </>
        )}
        <div className="mt-auto flex w-full flex-col gap-1 pt-8 lg:mt-0">
          <Button asChild block>
            {/* The way back is to the store, and not to an empty cart. */}
            <Link to="/orders/$orderId" params={{ orderId }} replace>
              {t('order.track')}
            </Link>
          </Button>
          <Button asChild variant="ghost" block>
            <Link to="/">{t('common.home')}</Link>
          </Button>
        </div>
      </div>
    </ShopShell>
  )
}
