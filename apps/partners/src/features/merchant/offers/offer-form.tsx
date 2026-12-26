import { zodResolver } from '@hookform/resolvers/zod'
import { categoriesQuery, deleteOffer, type Offer, OFFERS_KEY, offersQuery, offerState, productsQuery, saveOffer } from '@laffa/api'
import { AppError, cairoDayOf, cairoLastDayOf, formatDate, offerSchema, type OfferValues, priceText, WEEK } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { DayPicker } from '@laffa/ui/components/day-picker'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { Notice } from '@laffa/ui/components/notice'
import { SelectField } from '@laffa/ui/components/select-field'
import { Switch } from '@laffa/ui/components/switch'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { useId, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { showFirstError } from '../../../lib/show-first-error'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { Detail, DetailPart, Facts } from '../../dashboard/detail'
import { Labelled, SwitchRow } from '../../dashboard/form-parts'
import { ListItem } from '../../dashboard/list-item'
import { useChange } from '../../dashboard/use-change'
import { useUnsaved } from '../../dashboard/use-unsaved'
import { lastDay, offerName, offerWhen } from '../../offers/offer-text'
import { useMyStore } from '../shell/my-store'
import { OfferPreview } from './offer-preview'
import { useTargetName } from './offers-page'

type Fields = z.input<ReturnType<typeof offerSchema>>

const TARGETS = ['product', 'category', 'store', 'order'] as const
const KINDS = ['percent', 'amount'] as const
const app = getRouteApi('/_app/merchant')

function valuesOf(offer: Offer | undefined): Fields {
  if (!offer) {
    return {
      target: 'product', kind: 'percent', percent: '', amount: '', minOrder: '', from: cairoDayOf(new Date().toISOString()), to: '',
      isSometimes: false, days: [], fromTime: '', toTime: '', isActive: true,
    }
  }
  return {
    target: offer.target,
    productId: offer.product_id ?? undefined,
    categoryId: offer.category_id ?? undefined,
    kind: offer.discount_type,
    percent: offer.percent === null ? '' : String(offer.percent),
    amount: offer.amount_cents === null ? '' : priceText(offer.amount_cents),
    minOrder: offer.min_order_cents === null ? '' : priceText(offer.min_order_cents),
    from: cairoDayOf(offer.starts_at),
    to: cairoLastDayOf(offer.ends_at),
    isSometimes: Boolean(offer.weekdays ?? offer.daily_from),
    // Without days it runs on all of them.
    days: offer.weekdays ?? (offer.daily_from ? [...WEEK] : []),
    fromTime: offer.daily_from?.slice(0, 5) ?? '',
    toTime: offer.daily_to?.slice(0, 5) ?? '',
    isActive: offer.is_active,
  }
}

function DeleteOffer({ offer, onDeleted }: { offer: Offer; onDeleted(): Promise<void> }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const [isAsking, setIsAsking] = useState(false)
  const remove = useMutation({
    mutationFn: () => deleteOffer(client, offer.id),
    async onSuccess() {
      toast.success(t('merchant.offers.deleted'))
      await onDeleted()
      void queryClient.invalidateQueries({ queryKey: OFFERS_KEY })
    },
  })
  const { error } = remove
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          remove.reset()
          setIsAsking(true)
        }}
        className="text-danger"
      >
        {t('merchant.offers.delete')}
      </Button>
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t('merchant.offers.deleteTitle')}
        hint={t('merchant.offers.deleteBody')}
        confirmLabel={t('merchant.offers.delete')}
        cancelLabel={t('common.back')}
        danger
        pending={remove.isPending}
        error={error ? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`) : undefined}
        onConfirm={() => remove.mutate()}
      />
    </>
  )
}

function OfferForm({ offer, onClose }: { offer?: Offer; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const fieldError = useFieldError()
  const client = useSupabase()
  const navigate = useNavigate()
  const formId = useId()
  const store = useMyStore()
  const targetName = useTargetName()
  const { data: categories = [] } = useQuery(categoriesQuery(client, store.id))
  const { data: products } = useQuery(productsQuery(client, store.id))

  const schema = useMemo(() => offerSchema((id) => products?.find((product) => product.id === id)?.priceCents, offer), [products, offer])
  const [defaultValues] = useState(() => valuesOf(offer))
  const { control, register, setValue, getValues, reset, handleSubmit, formState } = useForm<Fields, unknown, OfferValues>({
    resolver: zodResolver(schema),
    shouldFocusError: false,
    defaultValues,
  })
  const { errors } = formState
  const values = { ...defaultValues, ...useWatch({ control }) }
  const { target, kind, isSometimes, isActive } = values
  const set = <Name extends keyof Fields>(name: Name, value: Fields[Name]) =>
    setValue(name, value as never, { shouldDirty: true, shouldValidate: formState.isSubmitted })
  // Many prices at once take a percentage only.
  const hasKinds = target === 'product' || target === 'order'
  const isPercent = !hasKinds || kind === 'percent'

  const unsaved = useUnsaved(formState.isDirty)
  const save = useChange(OFFERS_KEY, (next: OfferValues) => saveOffer(client, { id: offer?.id, storeId: store.id, values: next }))
  const submit = handleSubmit(
    (next) =>
      save.mutate(next, {
        onSuccess(id) {
          toast.success(t('common.saved'))
          if (offer) {
            reset(getValues())
            return
          }
          unsaved.release()
          void (isWide
            ? navigate({ to: '/merchant/offers/$offerId', params: { offerId: id }, replace: true })
            : navigate({ to: '/merchant/offers', replace: true }))
        },
      }),
    showFirstError,
  )

  return (
    <Detail
      title={offer ? offerName(t, locale, offer, targetName(offer)) : t('merchant.offers.new')}
      badge={<Switch checked={isActive} onCheckedChange={(next) => set('isActive', next)} label={t('merchant.offers.active')} pending={save.isPending} />}
      footer={
        <div className="flex gap-3">
          <Button type="submit" form={formId} loading={save.isPending} className="flex-1">
            {t('common.save')}
          </Button>
          {offer && (
            <DeleteOffer
              offer={offer}
              onDeleted={() => {
                unsaved.release()
                return navigate({ to: '/merchant/offers', replace: true })
              }}
            />
          )}
        </div>
      }
      onClose={onClose}
    >
      <form
        id={formId}
        method="post"
        noValidate
        className="flex flex-col gap-3 lg:gap-4 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32"
        onSubmit={(event) => {
          event.preventDefault()
          if (!save.isPending) void submit(event)
        }}
      >
        <fieldset disabled={save.isPending} className="contents">
          <DetailPart>
            <div className="flex flex-col gap-4">
              <Labelled label={t('merchant.offers.on')}>
                <ChoiceRow
                  look="segmented"
                  label={t('merchant.offers.on')}
                  value={target}
                  options={TARGETS.map((value) => ({ value, label: t(`merchant.offers.targets.${value}`) }))}
                  onChange={(next) => set('target', next)}
                  className="overflow-x-auto [&>button]:px-2"
                />
              </Labelled>
              {target === 'product' && (
                <Field label={t('merchant.offers.product')} error={fieldError(errors.productId)}>
                  <SelectField
                    value={values.productId}
                    onChange={(next) => set('productId', next)}
                    options={(products ?? []).map((product) => ({ value: product.id, label: product.name }))}
                    placeholder={t('merchant.offers.productPick')}
                    title={t('merchant.offers.product')}
                    closeLabel={t('common.close')}
                  />
                </Field>
              )}
              {target === 'category' && (
                <Field label={t('merchant.items.category')} error={fieldError(errors.categoryId)}>
                  <SelectField
                    value={values.categoryId}
                    onChange={(next) => set('categoryId', next)}
                    options={categories.map((category) => ({ value: category.id, label: category.name }))}
                    placeholder={t('merchant.items.categoryPick')}
                    title={t('merchant.items.category')}
                    closeLabel={t('common.close')}
                  />
                </Field>
              )}
              {target === 'order' && (
                <Field label={t('merchant.offers.minOrder')} error={fieldError(errors.minOrder)}>
                  <UnitInput unit={t('common.currency')} {...register('minOrder')} />
                </Field>
              )}
              <div className="grid gap-4 lg:grid-cols-2">
                {hasKinds && (
                  <Labelled label={t('merchant.offers.kind')}>
                    <ChoiceRow
                      look="segmented"
                      label={t('merchant.offers.kind')}
                      value={kind}
                      options={KINDS.map((value) => ({ value, label: t(`merchant.offers.${value}`) }))}
                      onChange={(next) => set('kind', next)}
                    />
                  </Labelled>
                )}
                {isPercent ? (
                  <Field key="percent" label={t('merchant.offers.percentLabel')} error={fieldError(errors.percent)}>
                    <UnitInput unit="%" inputMode="numeric" {...register('percent')} />
                  </Field>
                ) : (
                  <Field key="amount" label={t('merchant.offers.amountLabel')} error={fieldError(errors.amount)}>
                    <UnitInput unit={t('common.currency')} {...register('amount')} />
                  </Field>
                )}
              </div>
              <OfferPreview
                draft={{
                  target,
                  productId: values.productId,
                  categoryId: values.categoryId,
                  isPercent,
                  percent: values.percent ?? '',
                  amount: values.amount ?? '',
                  minOrder: values.minOrder ?? '',
                }}
                products={products ?? []}
              />
            </div>
          </DetailPart>
          <DetailPart>
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4 max-[22.5rem]:grid-cols-1">
                <Field label={t('merchant.offers.from')} error={fieldError(errors.from)}>
                  <Input type="date" dir="ltr" className="min-w-0 px-3" {...register('from')} />
                </Field>
                <Field label={t('merchant.offers.to')} error={fieldError(errors.to)}>
                  <Input type="date" dir="ltr" className="min-w-0 px-3" {...register('to')} />
                </Field>
              </div>
              <SwitchRow
                label={t('merchant.offers.sometimes')}
                hint={t('merchant.offers.sometimesHint')}
                checked={isSometimes}
                onChange={(next) => set('isSometimes', next)}
              />
              {isSometimes && (
                <>
                  <Labelled label={t('merchant.offers.days')} error={errors.days && t('errors.choice_required')}>
                    <DayPicker
                      label={t('merchant.offers.days')}
                      days={WEEK.map((day) => ({ value: day, short: t(`daysShort.${day}`), name: t(`days.${day}`) }))}
                      value={values.days ?? []}
                      onChange={(next) => set('days', next)}
                    />
                  </Labelled>
                  <div className="grid grid-cols-2 gap-4">
                    <Field label={t('merchant.offers.fromTime')} error={fieldError(errors.fromTime)}>
                      <Input type="time" dir="ltr" className="min-w-0 px-3" {...register('fromTime')} />
                    </Field>
                    <Field label={t('merchant.offers.toTime')} error={fieldError(errors.toTime)}>
                      <Input type="time" dir="ltr" className="min-w-0 px-3" {...register('toTime')} />
                    </Field>
                  </div>
                </>
              )}
            </div>
          </DetailPart>
        </fieldset>
      </form>
      {unsaved.sheet}
    </Detail>
  )
}

/** An offer that an admin stopped. The database refuses any change of it. */
function StoppedOffer({ offer, onClose }: { offer: Offer; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const targetName = useTargetName()
  const supportPhone = app.useRouteContext({ select: (context) => context.bootstrap.supportPhone })
  const name = offerName(t, locale, offer, targetName(offer))
  return (
    <Detail
      title={name}
      badge={<Badge variant="soldout">{t('merchant.offers.state.stopped')}</Badge>}
      footer={supportPhone && <SupportButton phone={supportPhone} variant="secondary" />}
      onClose={onClose}
    >
      <Notice tone="error" title={t('merchant.offers.stoppedTitle')}>
        {t('merchant.offers.stoppedBody')}
      </Notice>
      <Facts
        facts={[
          [t('merchant.offers.from'), formatDate(offer.starts_at, locale)],
          [t('merchant.offers.to'), lastDay(offer, locale)],
          [t('merchant.offers.days'), offerWhen(t, locale, offer)],
        ]}
      />
    </Detail>
  )
}

/** The offer that is open in the list, or an empty form for "new". */
export function OfferDetail({ id }: { id: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const store = useMyStore()
  const close = () => void navigate({ to: '/merchant/offers' })
  return (
    <ListItem id={id} query={offersQuery(useSupabase(), store.id)} pick={t('merchant.offers.pick')} onClose={close}>
      {(offer) =>
        offer && offerState(offer, Date.now()) === 'stopped' ? (
          <StoppedOffer offer={offer} onClose={close} />
        ) : (
          <OfferForm offer={offer} onClose={close} />
        )
      }
    </ListItem>
  )
}
