import { formatPrice, nameIn, quoteCents, quoteLineCents } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { Notice } from '@laffa/ui/components/notice'
import { Switch } from '@laffa/ui/components/switch'
import { Textarea } from '@laffa/ui/components/textarea'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Plus, Trash2 } from 'lucide-react'
import { useId } from 'react'
import { Controller, type FieldError as FormError, useFieldArray, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Box } from '../../orders/box'
import { PrepTimeChoice } from '../orders/prep-time'
import { useMyStore } from '../shell/my-store'
import { newQuoteItem, type QuoteForm } from './use-quote-form'

const MAX_ITEMS = 50

/** What the quote comes to while it is written, and whether the town takes an order of that size. */
export function useQuoteTotal({ form }: QuoteForm) {
  const items = useWatch({ control: form.control, name: 'items' })
  const { maxOrderCents } = useMyStore()
  const cents = quoteCents(items)
  return { cents, isTooBig: maxOrderCents !== null && cents > maxOrderCents }
}

function ItemFields({ quote: { form }, index, onRemove }: { quote: QuoteForm; index: number; onRemove?(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const { control, register } = form
  const item = useWatch({ control, name: `items.${index}` })
  const errors = form.formState.errors.items?.[index]
  const name = item.name.trim() || `${t('merchant.rx.item')} ${index + 1}`
  const cents = quoteLineCents(item)
  return (
    <li>
      <Box>
        <div role="group" aria-label={name} className="flex flex-col gap-3">
          <div className="flex items-end gap-1">
            <div className="min-w-0 flex-1">
              <Field label={t('merchant.rx.item')} error={fieldError(errors?.name)}>
                <Input autoComplete="off" maxLength={100} {...register(`items.${index}.name`)} />
              </Field>
            </div>
            {onRemove && (
              <Button type="button" variant="ghost" size="icon" aria-label={t('merchant.rx.removeItem', { name })} onClick={onRemove} className="-me-2 text-muted-foreground">
                <Trash2 aria-hidden />
              </Button>
            )}
          </div>
          {item.isAvailable && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('merchant.rx.pieces')} error={fieldError(errors?.pieces)}>
                <Input dir="ltr" inputMode="numeric" autoComplete="off" className="rtl:text-end" {...register(`items.${index}.pieces`)} />
              </Field>
              <Field label={t('merchant.rx.priceEach')} error={fieldError(errors?.price)}>
                <UnitInput unit={t('common.currency')} {...register(`items.${index}.price`)} />
              </Field>
            </div>
          )}
          <div className="flex items-center gap-3">
            <Controller
              control={control}
              name={`items.${index}.isAvailable`}
              render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} label={`${t('merchant.rx.available')}: ${name}`} />}
            />
            <span aria-hidden className="text-small">
              {t(item.isAvailable ? 'merchant.rx.available' : 'merchant.rx.notAvailable')}
            </span>
            {cents !== null && <span className="ms-auto font-extrabold">{formatPrice(cents, locale)}</span>}
          </div>
        </div>
      </Box>
    </li>
  )
}

/** The items with their final prices, how long it takes, and a word to the customer. */
export function QuoteFields({ quote }: { quote: QuoteForm }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const noteId = useId()
  const errorId = useId()
  const store = useMyStore()
  const { form } = quote
  const list = useFieldArray({ control: form.control, name: 'items' })
  const { cents, isTooBig } = useQuoteTotal(quote)
  const { errors } = form.formState
  const missing = fieldError(errors.items?.root ?? (errors.items as { message?: string } | undefined as FormError | undefined))
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {list.fields.map((field, index) => (
          <ItemFields key={field.id} quote={quote} index={index} onRemove={list.fields.length > 1 ? () => list.remove(index) : undefined} />
        ))}
      </ul>
      {missing && <FieldError id={errorId}>{missing}</FieldError>}
      {list.fields.length < MAX_ITEMS && (
        <Button type="button" variant="outline" block onClick={() => list.append(newQuoteItem(), { focusName: `items.${list.fields.length}.name` })}>
          <Plus aria-hidden />
          {t('merchant.rx.addItem')}
        </Button>
      )}
      {isTooBig && store.center && (
        <Notice tone="error">
          {t('merchant.rx.tooBig', { center: nameIn(locale, store.center), max: formatPrice(store.maxOrderCents ?? 0, locale), total: formatPrice(cents, locale) })}
        </Notice>
      )}
      <Box>
        <div className="flex flex-col gap-3">
          <p aria-hidden className="text-small font-semibold">
            {t('merchant.orders.prepTitle')}
          </p>
          <PrepTimeChoice value={quote.time} onChange={quote.setTime} error={fieldError(errors.minutes)} input={form.register('minutes')} />
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <label htmlFor={noteId} className="text-small font-semibold">
                {t('merchant.rx.customerNote')}
              </label>
              <Badge variant="closed">{t('common.optional')}</Badge>
            </div>
            <Textarea id={noteId} maxLength={500} {...form.register('note')} />
          </div>
        </div>
      </Box>
      <Notice tone="info">{t('merchant.rx.finalPrice')}</Notice>
    </div>
  )
}
