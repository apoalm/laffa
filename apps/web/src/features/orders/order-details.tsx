import type { MyOrder, MyOrderItem } from '@laffa/api'
import { formatNumber, formatPrice, kilosText, nameIn } from '@laffa/shared'
import { Disclosure } from '@laffa/ui/components/disclosure'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { type LucideIcon, MapPin, PenLine } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { ownName } from '../../lib/names'
import { useAddressText } from '../address/address-text'
import { LaffaDiscountRow, SumRow, TotalRow } from '../cart/cart-summary'

function Item({ item }: { item: MyOrderItem }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <li className="flex gap-3 py-3 text-small">
      <span className="min-w-6 shrink-0 font-extrabold text-orange-600">
        {item.grams === null ? `${formatNumber(item.pieces ?? 1, locale)}×` : t('item.kilos', { amount: kilosText(item.grams) })}
      </span>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <p className="font-extrabold">
          <bdi>{ownName(locale, item)}</bdi>
        </p>
        {item.options.length > 0 && (
          <p className="text-hint text-muted-foreground">
            <bdi>{item.options.map((option) => ownName(locale, option)).join(' · ')}</bdi>
          </p>
        )}
      </div>
      <span className="shrink-0 font-extrabold">{formatPrice(item.totalCents, locale)}</span>
    </li>
  )
}

function Fact({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="mt-4 flex gap-3 text-small">
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-orange-600" />
      <div className="min-w-0">
        <h3 className="text-small font-extrabold">{title}</h3>
        <div className="text-muted-foreground wrap-anywhere">{children}</div>
      </div>
    </div>
  )
}

/** What was ordered, what it cost, and where it goes. All of it is a copy from the moment of the order. */
export function OrderDetails({ order }: { order: MyOrder }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { labelOf, streetOf } = useAddressText()
  const price = (cents: number) => formatPrice(cents, locale)
  const { address } = order
  return (
    <Disclosure title={t('order.details')}>
      <ul className="divide-y divide-sand-200 border-b">
        {order.items.map((item) => (
          <Item key={item.id} item={item} />
        ))}
      </ul>
      <dl className="divide-y divide-sand-200">
        <SumRow label={t('cart.items')}>{price(order.originalCents)}</SumRow>
        {order.itemsDiscountCents > 0 && <SumRow label={t('cart.itemDiscounts')} isDiscount>{`− ${price(order.itemsDiscountCents)}`}</SumRow>}
        {order.orderDiscountCents > 0 && <SumRow label={t('cart.orderDiscount')} isDiscount>{`− ${price(order.orderDiscountCents)}`}</SumRow>}
        <SumRow label={t('cart.delivery')}>{price(order.deliveryFeeCents)}</SumRow>
        <LaffaDiscountRow couponCents={order.payment.couponCents} walletCents={order.payment.walletCents} />
        <TotalRow>{price(order.payment.cashCents)}</TotalRow>
      </dl>
      {address && (
        <Fact icon={MapPin} title={t('order.address')}>
          <p>
            <bdi>{labelOf(address.label)}</bdi>
            {` · ${nameIn(locale, order.zone)}`}
          </p>
          <OwnText lines="all">{streetOf(address)}</OwnText>
        </Fact>
      )}
      {order.note && (
        <Fact icon={PenLine} title={t('cart.note')}>
          <OwnText lines="all">{order.note}</OwnText>
        </Fact>
      )}
    </Disclosure>
  )
}
