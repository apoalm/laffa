import type { Address, MyPrescription } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { ChoiceCards } from '@laffa/ui/components/choice-cards'
import { Notice } from '@laffa/ui/components/notice'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Problem } from '../../components/problem'
import { AddressLines } from '../address/address-list'
import { useAddressText } from '../address/address-text'
import { useAddresses } from '../address/use-addresses'
import { CartSummary } from '../cart/cart-summary'
import { CouponBox } from '../cart/coupon-box'
import { WalletSwitch } from '../cart/wallet-switch'
import { useQuote } from './use-quote'

type PickAddressProps = { addresses: readonly Address[]; centerId: number | undefined; value: string | null; isGone: boolean; onChange(id: string): void }

/** `isGone`: the address of the request is gone, or its area is another one now. Nothing goes to another place in silence. */
function PickAddress({ addresses, centerId, value, isGone, onChange }: PickAddressProps) {
  const { t } = useTranslation()
  const { labelOf } = useAddressText()
  const titleId = useId()
  const isUsable = ({ zone }: Address) => zone !== null && zone.centerId === centerId
  return (
    <Card className="flex flex-col gap-3">
      <h3 id={titleId} className="text-body font-extrabold">
        {t('address.deliverTo')}
      </h3>
      {isGone && <Notice tone="error">{t('rx.follow.pickAddress')}</Notice>}
      <ChoiceCards
        labelledBy={titleId}
        value={value}
        onChange={onChange}
        options={addresses.map((one) => ({
          value: one.id,
          label: labelOf(one.label),
          disabled: !isUsable(one),
          children: <AddressLines address={one} isClosed={!isUsable(one)} />,
        }))}
      />
      <Button asChild variant="outline" block>
        <Link to="/account/addresses/$addressId" params={{ addressId: 'new' }}>
          <Plus aria-hidden />
          {t('address.new')}
        </Link>
      </Button>
    </Card>
  )
}

/** Where the order goes and what it costs. It lives as long as the page, so a sheet that is closed loses nothing. */
export function useOrderToConfirm(prescription: MyPrescription, userId: string) {
  const addresses = useAddresses(userId)
  const [picked, setPicked] = useState<string | null>(null)
  const [isPicking, setIsPicking] = useState(false)
  // Its delivery was priced for this area.
  const own = addresses.data?.find(({ id, zone }) => id === prescription.addressId && zone?.id === prescription.zoneId)
  const address = addresses.data?.find(({ id, zone }) => id === picked && zone !== null) ?? own
  const quote = useQuote(prescription, address?.id ?? null)
  return {
    addresses,
    address,
    quote,
    /** They have to choose one before there is a price. */
    mustPick: addresses.data !== undefined && !own && !address,
    isGone: addresses.data !== undefined && !own,
    isPicking,
    startPicking: () => setIsPicking(true),
    pick(id: string) {
      setPicked(id)
      setIsPicking(false)
    },
    centerId: prescription.store?.centerId,
  }
}

export type OrderToConfirm = ReturnType<typeof useOrderToConfirm>

/** The last look before the quote becomes an order. */
export function ConfirmOrder({ order }: { order: OrderToConfirm }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { zoneOf, labelOf } = useAddressText()
  const { addresses, address, quote, mustPick, isGone, isPicking } = order
  const { price, summed, problem } = quote
  const isClosed = price !== undefined && price.state !== 'open'
  const isWaiting = addresses.isPending || (address !== undefined && quote.isLoading)
  return (
    <div className="flex flex-col gap-3">
      {addresses.isError && !addresses.data && (
        <LoadFailed error={addresses.error} isRetrying={addresses.isFetching} onRetry={() => void addresses.refetch()} />
      )}
      {addresses.data && (mustPick || isPicking || isGone) ? (
        <PickAddress addresses={addresses.data} centerId={order.centerId} value={address?.id ?? null} isGone={isGone} onChange={order.pick} />
      ) : (
        address && (
          <Card className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="text-hint text-muted-foreground">{t('rx.chat.address')}</h3>
              <p className="font-extrabold wrap-anywhere">
                <bdi>{labelOf(address.label)}</bdi>
              </p>
              <AddressLines address={address} />
            </div>
            <Button type="button" variant="ghost" onClick={order.startPicking} className="-me-3 min-h-11 px-3 text-small text-orange-700">
              {t('rx.chat.changeAddress')}
            </Button>
          </Card>
        )
      )}
      <CouponBox laffa={price ?? null} isLoading={quote.isLoading} isGuest={false} couponCode={quote.couponCode} onChange={quote.setCouponCode} />
      {price && <WalletSwitch quote={price} isOn={quote.usesWallet} onChange={quote.setUsesWallet} />}
      {address && (
        <Card>
          <CartSummary state={summed} zone={zoneOf(address) ?? null} />
        </Card>
      )}
      {problem && problem !== 'quote_changed' && <Problem error={null} text={t(`errors.${problem}`)} />}
      {price && !isClosed && <p className="text-hint text-muted-foreground">{t('rx.chat.cash')}</p>}
      <Button
        type="button"
        block
        loading={quote.isAccepting || isWaiting}
        disabled={!isWaiting && (!price || quote.isOld || isClosed || quote.isDeclining)}
        onClick={quote.accept}
      >
        {price ? t('rx.chat.place', { price: formatPrice(summed.dueCents, locale) }) : t(isWaiting ? 'common.loading' : 'rx.chat.confirm')}
      </Button>
    </div>
  )
}
