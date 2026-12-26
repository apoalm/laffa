import { couponCodeOf, formatPrice } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { TicketPercent, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cartActions, useDiscount } from './cart-store'
import type { CartQuote } from './use-cart-quote'

/** The database says what a code is worth, and only to somebody who signed in. */
export function CouponBox({ state, isGuest }: { state: CartQuote; isGuest: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const { couponCode } = useDiscount()
  const [text, setText] = useState(couponCode ?? '')
  const [isInvalid, setIsInvalid] = useState(false)
  const [wasRemoved, setWasRemoved] = useState(false)

  const answer = state.laffa?.coupon
  const coupon = couponCode !== null && answer?.code === couponCode ? answer : null
  if (coupon && coupon.problem === null) {
    return (
      <Card className="flex flex-col gap-3">
        <h2 className="text-title font-extrabold">{t('coupon.title')}</h2>
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-teal-500 bg-teal-50 py-2 ps-4 pe-2 text-teal-700">
          <TicketPercent aria-hidden className="size-5 shrink-0" />
          <div role="status" className="min-w-0 flex-1">
            <p className="font-extrabold wrap-anywhere">
              <bdi dir="ltr">{coupon.code}</bdi>
            </p>
            <p className="text-small">{t('coupon.applied', { amount: formatPrice(coupon.discountCents, locale) })}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('coupon.remove')}
            onClick={() => {
              setText('')
              setWasRemoved(true)
              cartActions.setCoupon(null)
            }}
          >
            <X aria-hidden />
          </Button>
        </div>
      </Card>
    )
  }

  // What was said about a code is not about the one that is typed now.
  const isTheirs = couponCode !== null && couponCodeOf(text) === couponCode
  const price = (cents: number) => formatPrice(cents, locale)
  const error = isInvalid
    ? t('errors.coupon_code_invalid')
    : isTheirs && coupon?.problem
      ? t(`coupon.problem.${coupon.problem}`, { min: price(coupon.minOrderCents), missing: price(coupon.missingCents) })
      : null
  const hint = isGuest && isTheirs ? t('coupon.guest') : null

  function apply() {
    const code = couponCodeOf(text)
    if (code === null && (text.trim() || couponCode === null)) {
      setIsInvalid(true)
      input.current?.focus()
      return
    }
    setText(code ?? '')
    if (code !== couponCode) cartActions.setCoupon(code)
  }

  return (
    <Card>
      <form
        noValidate
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          apply()
        }}
      >
        <label htmlFor={id} className="mb-1 text-title font-extrabold">
          {t('coupon.title')}
        </label>
        <div className="flex gap-2">
          <Input
            ref={input}
            id={id}
            dir="ltr"
            value={text}
            placeholder={t('coupon.placeholder')}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            autoFocus={wasRemoved}
            aria-invalid={error !== null}
            aria-describedby={error || hint ? `${id}-message` : undefined}
            onChange={(event) => {
              setText(event.target.value)
              setIsInvalid(false)
            }}
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="secondary" loading={!isGuest && isTheirs && !coupon && state.isLoading} className="shrink-0">
            {t('coupon.apply')}
          </Button>
        </div>
        {error ? (
          <FieldError id={`${id}-message`}>{error}</FieldError>
        ) : (
          hint && (
            <p id={`${id}-message`} className="text-hint text-muted-foreground">
              {hint}
            </p>
          )
        )}
      </form>
    </Card>
  )
}
