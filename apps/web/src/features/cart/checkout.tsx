import { storeQuery } from '@laffa/api'
import type { Cart } from '@laffa/shared'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Problem } from '../../components/problem'
import { cartStoreName, ownName } from '../../lib/names'
import { AddressChoice } from '../address/address-choice'
import { useAddressText } from '../address/address-text'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { CartLines } from './cart-lines'
import { CartNotices } from './cart-notices'
import { cartActions, useDiscount } from './cart-store'
import { CartSummary } from './cart-summary'
import { CouponBox } from './coupon-box'
import { ClosedDialog, PriceDialog } from './order-dialogs'
import { NoteField, NothingToPay, PaymentBox } from './order-options'
import { PlaceBar } from './place-bar'
import { PrescriptionCard } from './prescription-card'
import { useCartQuote } from './use-cart-quote'
import { useCheckout } from './use-checkout'
import { usePlaceOrder } from './use-place-order'
import { usePrescription } from './use-prescription'
import { WalletSwitch } from './wallet-switch'
import { useWelcomeBack } from './welcome-back'

/** A cart with something in it: what is in it, where it goes, what it costs, and the button. */
export function Checkout({ cart, onSent }: { cart: NonNullable<Cart>; onSent(orderId: string): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const checkout = useCheckout(cart)
  const { customer, isUnknown, address, form, zoneId } = checkout
  const state = useCartQuote({ zoneId, userId: customer?.id ?? null })
  const { quote, laffa } = state
  const discount = useDiscount()
  const { data: store } = useQuery(storeQuery(usePublicClient(), cart.storeId))
  const order = usePlaceOrder({ onSent, onAddressSaved: checkout.choose })
  const { zoneOf } = useAddressText()
  useWelcomeBack(customer)

  const storeName = cartStoreName(locale, cart)
  const problems = cart.lines.flatMap((line) => {
    const { problem } = state.lineOf(line)
    return problem ? [{ line, problem }] : []
  })
  const isGuest = !customer && !isUnknown
  const rxItems = cart.lines.filter((line) => state.lineOf(line).needsPrescription)
  const prescription = usePrescription(cart, { isNeeded: rxItems.length > 0, isCustomer: customer !== null })
  const { ask, forget } = prescription
  // The database looks again when the order comes. Its card says it better than the button.
  const refusal = order.isPending ? null : order.problem
  useEffect(() => {
    if (refusal === 'prescription_missing') forget()
    if (refusal === 'prescription_required') ask()
  }, [refusal, ask, forget])
  const isPendingFull = order.problem === 'too_many_pending_orders'
  // What was said about a cart is over once it changed. A lost order is not.
  const isAboutThis = order.isUnsure || order.failedId === cart.requestId
  const problem = isAboutThis && !isPendingFull && order.problem !== 'store_closed' ? order.problem : null

  function place() {
    if (!customer || !prescription.check()) return
    const common = { userId: customer.id, cart, ...discount }
    const send = (chosen: Parameters<typeof order.place>[0]['address'], toZoneId: number) => {
      if (quote && !state.isOld && quote.deliveryFeeCents !== null) {
        order.place({ ...common, address: chosen, zoneId: toZoneId, totalCents: state.dueCents, cartCents: quote.totalCents, walletCents: laffa?.walletCents ?? 0 })
      }
    }
    if (address) send(address.id, address.zoneId)
    else void form.handleSubmit((values) => send(values, values.zone_id))()
  }

  const zone = address ? zoneOf(address) : zoneOf({ zone: checkout.center?.zones.map((one) => ({ ...one, centerId: cart.centerId })).find(({ id }) => id === zoneId) ?? null })
  return (
    <ShopShell
      header={<TitleBar hasBack title={t('cart.title')} />}
      hasNav={false}
      hasCart={false}
      className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-6"
    >
      {/* On a phone everything is one column, or the button could not stay at its bottom. */}
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-3">
        <CartNotices storeName={storeName} centerId={cart.centerId} store={store} quote={quote} problems={problems} isPendingFull={isPendingFull} />
        <CartLines cart={cart} lineOf={state.lineOf} store={store} />
        {rxItems.length > 0 && !isUnknown && (
          <PrescriptionCard prescription={prescription} items={rxItems.map((line) => ownName(locale, line))} isGuest={isGuest} />
        )}
        <AddressChoice checkout={checkout} />
        <NoteField note={cart.note} />
      </div>
      <div className="contents lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-3">
        <CouponBox laffa={laffa} isLoading={state.isLoading} isGuest={isGuest} couponCode={discount.couponCode} onChange={cartActions.setCoupon} />
        {laffa && <WalletSwitch quote={laffa} isOn={discount.usesWallet} onChange={cartActions.setUsesWallet} />}
        <section aria-labelledby={titleId} className="rounded-xl bg-card p-4 shadow-sm">
          <h2 id={titleId} className="mb-1 text-title font-extrabold">
            {t('cart.summary')}
          </h2>
          <CartSummary state={state} zone={zone} />
        </section>
        {laffa?.cashDueCents === 0 && laffa.deliveryFeeCents !== null ? <NothingToPay /> : <PaymentBox />}
        <PlaceBar
          state={state}
          isGuest={isGuest}
          isBlocked={problems.length > 0 || !quote || quote.state !== 'open' || quote.isBelowMin || quote.isOverMax || checkout.isOtherTown || checkout.mustChoose}
          isLoading={isUnknown || (customer !== null && checkout.addresses.isPending) || prescription.isUploading}
          isPending={order.isPending}
          onPlace={place}
        >
          {problem && <Problem error={null} text={t(order.isUnsure ? 'cart.offline' : `errors.${problem}`)} />}
        </PlaceBar>
      </div>
      <PriceDialog change={order.change} onConfirm={order.place} onClose={order.dropChange} />
      <ClosedDialog open={order.problem === 'store_closed' && !order.isPending} storeName={storeName} store={store} onClose={order.reset} />
    </ShopShell>
  )
}
