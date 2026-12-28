import { couponCodeOf, formatPrice, type OrderQuote } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { TicketPercent, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

type CouponBoxProps = {
  /** Null for a guest, and until the database has answered. */
  laffa: OrderQuote | null
  isLoading: boolean
  isGuest: boolean
  couponCode: string | null
  onChange(couponCode: string | null): void
}

/** The database says what a code is worth, and only to somebody who signed in. */
export function CouponBox({ laffa, isLoading, isGuest, couponCode, onChange }: CouponBoxProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const remove = useRef<HTMLButtonElement>(null)
  const [text, setText] = useState(couponCode ?? '')
  const [isInvalid, setIsInvalid] = useState(false)
  // A banner in another tab may give one while this page is open.
  const [lastCode, setLastCode] = useState(couponCode)
  if (couponCode !== lastCode) {
    setLastCode(couponCode)
    setText(couponCode ?? '')
  }

  const answer = laffa?.coupon
  const coupon = couponCode !== null && answer?.code === couponCode ? answer : null
  const isApplied = coupon !== null && coupon.problem === null
  const said = isApplied ? t('coupon.applied', { amount: formatPrice(coupon.discountCents, locale) }) : ''

  // What had the focus is gone after the coupon was applied or removed. Only then does it move: the coupon may also
  // come and go while somebody is busy elsewhere.
  const wasPressed = useRef(false)
  const hasProblem = Boolean(coupon?.problem)
  useEffect(() => {
    if (!wasPressed.current) return
    if (document.activeElement === document.body) (isApplied ? remove : input).current?.focus()
    if (isApplied || hasProblem || couponCode === null) wasPressed.current = false
  }, [isApplied, hasProblem, couponCode])

  // It is there before there is anything to say, or screen readers would miss it.
  const live = (
    <p role="status" className="sr-only">
      {said}
    </p>
  )
  if (isApplied) {
    return (
      <Card className="flex flex-col gap-3">
        {live}
        <h2 className="text-title font-extrabold">{t('coupon.title')}</h2>
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-teal-500 bg-teal-50 py-2 ps-4 pe-2 text-teal-700">
          <TicketPercent aria-hidden className="size-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-extrabold wrap-anywhere">
              <bdi dir="ltr">{coupon.code}</bdi>
            </p>
            <p aria-hidden className="text-small">
              {said}
            </p>
          </div>
          <Button
            ref={remove}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('coupon.remove')}
            onClick={() => {
              wasPressed.current = true
              onChange(null)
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
    wasPressed.current = true
    if (code !== couponCode) onChange(code)
  }

  return (
    <Card className="flex flex-col">
      {live}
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
            aria-invalid={error !== null}
            aria-describedby={error || hint ? `${id}-message` : undefined}
            onChange={(event) => {
              setText(event.target.value)
              setIsInvalid(false)
            }}
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="secondary" loading={!isGuest && isTheirs && !coupon && isLoading} className="shrink-0">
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
