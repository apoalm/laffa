import { Badge } from '@laffa/ui/components/badge'
import { Card } from '@laffa/ui/components/card'
import { ChoiceCards } from '@laffa/ui/components/choice-cards'
import { Textarea } from '@laffa/ui/components/textarea'
import { Banknote, Check } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { cartActions } from './cart-store'

/** The note is a part of the cart, so it is there after a reload too. */
export function NoteField({ note }: { note: string }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="text-title font-extrabold">
          {t('cart.note')}
        </label>
        <Badge variant="closed">{t('common.optional')}</Badge>
      </div>
      <Textarea id={id} value={note} maxLength={500} placeholder={t('cart.notePlaceholder')} onChange={(event) => cartActions.setNote(event.target.value)} />
    </Card>
  )
}

/** In the place of the way to pay. */
export function NothingToPay() {
  const { t } = useTranslation()
  return (
    <Card className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
        <Check aria-hidden className="size-5" />
      </span>
      <div className="min-w-0">
        <h2 className="text-option font-extrabold">{t('cart.nothingToPay')}</h2>
        <p className="text-small text-muted-foreground">{t('cart.nothingToPayHint')}</p>
      </div>
    </Card>
  )
}

/** There is one way to pay. It is shown so that everybody has the cash ready. */
export function PaymentBox() {
  const { t } = useTranslation()
  const titleId = useId()
  return (
    <Card className="flex flex-col gap-3">
      <h2 id={titleId} className="text-title font-extrabold">
        {t('cart.payment')}
      </h2>
      <ChoiceCards
        labelledBy={titleId}
        value="cash"
        options={[
          {
            value: 'cash',
            label: t('cart.cash'),
            icon: (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <Banknote aria-hidden className="size-5" />
              </span>
            ),
            children: <span className="text-small text-muted-foreground">{t('cart.cashHint')}</span>,
          },
        ]}
      />
    </Card>
  )
}
