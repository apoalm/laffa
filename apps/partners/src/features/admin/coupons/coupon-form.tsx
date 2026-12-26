import { zodResolver } from '@hookform/resolvers/zod'
import { type AdminCoupon, COUPONS_KEY, couponsQuery, couponState, placesQuery, saveCoupon, sectionsQuery } from '@laffa/api'
import { AppError, cairoDayOf, cairoLastDayOf, couponSchema, formatPrice, joinList, nameIn, priceText } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { SelectField } from '@laffa/ui/components/select-field'
import { Switch } from '@laffa/ui/components/switch'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { showFirstError } from '../../../lib/show-first-error'
import { Detail, DetailPart } from '../../dashboard/detail'
import { Labelled, SwitchRow } from '../../dashboard/form-parts'
import { ListItem } from '../../dashboard/list-item'
import { useChange } from '../../dashboard/use-change'
import { STATE_LOOKS, useUsedText } from './coupon-look'

type Fields = z.input<typeof couponSchema>
type Values = z.output<typeof couponSchema>

/** For "every one" in a list, whose numbers start at 1. */
const EVERY = 0
/** What the database says about the code alone. */
const ABOUT_CODE: readonly string[] = ['coupon_code_taken', 'coupon_used']

function valuesOf(coupon: AdminCoupon | undefined, now: number): Fields {
  if (!coupon) {
    return {
      kind: 'percent', perCustomer: '1', from: cairoDayOf(new Date(now).toISOString()), centerId: null, sectionId: null, isFirstOnly: false, isActive: true,
    }
  }
  const { percent, amount_cents: amount, max_discount_cents: cap, min_order_cents: min } = coupon
  return {
    code: coupon.code,
    kind: coupon.discount_type,
    value: percent === null ? priceText(amount ?? 0) : String(percent),
    cap: cap === null ? '' : priceText(cap),
    min: min === 0 ? '' : priceText(min),
    centerId: coupon.center_id,
    sectionId: coupon.section_id,
    from: cairoDayOf(coupon.starts_at),
    to: coupon.ends_at ? cairoLastDayOf(coupon.ends_at) : '',
    maxUses: coupon.max_uses === null ? '' : String(coupon.max_uses),
    perCustomer: String(coupon.max_uses_per_customer),
    isFirstOnly: coupon.first_order_only,
    isActive: coupon.is_active,
  }
}

/** What Laffa got for its money. */
function Stats({ coupon, now }: { coupon: AdminCoupon; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const usedText = useUsedText()
  const state = couponState(coupon, now)
  return (
    <DetailPart>
      <div className="flex items-center justify-between gap-3">
        <p className="font-extrabold">{usedText(coupon)}</p>
        <Badge variant={STATE_LOOKS[state]}>{t(`admin.coupons.state.${state}`)}</Badge>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        {([['cost', coupon.costCents], ['sales', coupon.salesCents]] as const).map(([name, cents]) => (
          <div key={name} className="rounded-xl bg-background px-4 py-3">
            <dt className="text-hint text-muted-foreground">{t(`admin.coupons.${name}`)}</dt>
            <dd className="text-h3">{formatPrice(cents, locale)}</dd>
          </div>
        ))}
      </dl>
    </DetailPart>
  )
}

function CouponForm({ coupon, now, onClose }: { coupon?: AdminCoupon; now: number; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const fieldError = useFieldError()
  const client = useSupabase()
  const navigate = useNavigate()
  const formId = useId()
  const { data: sections = [] } = useQuery(sectionsQuery(client))
  const { data: places = [] } = useQuery(placesQuery(client))

  const [defaultValues] = useState(() => valuesOf(coupon, Date.now()))
  const { control, register, setValue, setError, setFocus, handleSubmit, formState } = useForm<Fields, unknown, Values>({
    resolver: zodResolver(couponSchema),
    shouldFocusError: false,
    defaultValues,
  })
  const { errors } = formState
  const { kind = 'percent', centerId, sectionId, isFirstOnly = false, isActive = true } = useWatch({ control })
  const set = <Name extends keyof Fields>(name: Name, value: Fields[Name]) =>
    setValue(name, value as never, { shouldValidate: formState.isSubmitted })

  const save = useChange(COUPONS_KEY, (values: Values) => saveCoupon(client, { id: coupon?.id, values }), { quiet: true })
  const submit = handleSubmit(
    (values) =>
      save.mutate(values, {
        onSuccess(id) {
          toast.success(t('common.saved'))
          if (coupon) return
          void (isWide
            ? navigate({ to: '/admin/coupons/$couponId', params: { couponId: String(id) }, replace: true })
            : navigate({ to: '/admin/coupons', replace: true }))
        },
        onError(error) {
          const code = error instanceof AppError ? error.code : 'unknown'
          if (!ABOUT_CODE.includes(code)) return void toast.error(t(`errors.${code}`))
          setError('code', { message: code })
          setFocus('code')
        },
      }),
    showFirstError,
  )

  const isPercent = kind === 'percent'
  const currency = t('common.currency')
  const centers = places.flatMap((governorate) =>
    governorate.centers.map((center) => ({ value: center.id, label: joinList(locale, [nameIn(locale, center), nameIn(locale, governorate)]) })),
  )
  const pair = 'grid gap-4 lg:grid-cols-2'
  return (
    <Detail
      title={coupon ? <bdi dir="ltr">{coupon.code}</bdi> : t('admin.coupons.new')}
      badge={<Switch checked={isActive} onCheckedChange={(next) => set('isActive', next)} label={t('admin.coupons.active')} />}
      footer={
        <Button type="submit" form={formId} loading={save.isPending} block>
          {t('common.save')}
        </Button>
      }
      onClose={onClose}
    >
      {coupon && <Stats coupon={coupon} now={now} />}
      <DetailPart>
        <form
          id={formId}
          method="post"
          noValidate
          className="flex flex-col gap-4 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32"
          onSubmit={(event) => {
            event.preventDefault()
            if (!save.isPending) void submit(event)
          }}
        >
          <div className={pair}>
            <Field label={t('admin.coupons.code')} hint={t('admin.coupons.codeHint')} error={fieldError(errors.code)}>
              <Input
                dir="ltr"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                readOnly={(coupon?.uses ?? 0) > 0}
                className="read-only:bg-sand-100 read-only:text-muted-foreground"
                {...register('code')}
              />
            </Field>
            <Labelled label={t('admin.coupons.kind')}>
              <ChoiceRow
                look="segmented"
                label={t('admin.coupons.kind')}
                value={kind}
                options={[
                  { value: 'percent', label: t('admin.coupons.percent') },
                  { value: 'amount', label: t('admin.coupons.amount') },
                ]}
                onChange={(next) => set('kind', next)}
              />
            </Labelled>
          </div>
          <div className={pair}>
            <Field label={t('admin.coupons.value')} error={fieldError(errors.value)}>
              <UnitInput unit={isPercent ? '%' : currency} {...register('value')} />
            </Field>
            {isPercent && (
              <Field label={t('admin.coupons.cap')} optionalLabel={t('common.optional')} error={fieldError(errors.cap)}>
                <UnitInput unit={currency} placeholder={t('admin.coupons.noLimit')} {...register('cap')} />
              </Field>
            )}
            <Field label={t('admin.coupons.min')} optionalLabel={t('common.optional')} error={fieldError(errors.min)}>
              <UnitInput unit={currency} {...register('min')} />
            </Field>
          </div>
          <div className={pair}>
            <Field label={t('admin.coupons.center')}>
              <SelectField
                value={centerId ?? EVERY}
                onChange={(next) => set('centerId', next === EVERY ? null : next)}
                options={[{ value: EVERY, label: t('admin.coupons.everyCenter') }, ...centers]}
                placeholder={t('admin.coupons.everyCenter')}
                title={t('admin.coupons.center')}
                closeLabel={t('common.close')}
              />
            </Field>
            <Field label={t('admin.coupons.section')}>
              <SelectField
                value={sectionId ?? EVERY}
                onChange={(next) => set('sectionId', next === EVERY ? null : next)}
                options={[
                  { value: EVERY, label: t('admin.coupons.everySection') },
                  // Coupons are for orders from stores.
                  ...sections
                    .filter((section) => section.kind === 'products' && (section.isActive || section.id === sectionId))
                    .map((section) => ({ value: section.id, label: nameIn(locale, section) })),
                ]}
                placeholder={t('admin.coupons.everySection')}
                title={t('admin.coupons.section')}
                closeLabel={t('common.close')}
              />
            </Field>
          </div>
          <div className={pair}>
            <Field label={t('admin.coupons.from')} error={fieldError(errors.from)}>
              <Input type="date" dir="ltr" {...register('from')} />
            </Field>
            <Field label={t('admin.coupons.to')} optionalLabel={t('common.optional')} error={fieldError(errors.to)}>
              <Input type="date" dir="ltr" {...register('to')} />
            </Field>
          </div>
          <div className={pair}>
            <Field label={t('admin.coupons.maxUses')} optionalLabel={t('common.optional')} error={fieldError(errors.maxUses)}>
              <UnitInput unit={t('admin.coupons.times')} inputMode="numeric" placeholder={t('admin.coupons.noLimit')} {...register('maxUses')} />
            </Field>
            <Field label={t('admin.coupons.perCustomer')} error={fieldError(errors.perCustomer)}>
              <UnitInput unit={t('admin.coupons.times')} inputMode="numeric" {...register('perCustomer')} />
            </Field>
          </div>
          <SwitchRow
            label={t('admin.coupons.first')}
            hint={t('admin.coupons.firstHint')}
            checked={isFirstOnly}
            onChange={(next) => set('isFirstOnly', next)}
          />
        </form>
      </DetailPart>
    </Detail>
  )
}

/** The coupon that is open in the list, or an empty form for "new". */
export function CouponDetail({ id }: { id: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [now] = useState(() => Date.now())
  const close = () => void navigate({ to: '/admin/coupons' })
  return (
    <ListItem id={id} query={couponsQuery(useSupabase())} pick={t('errors.choice_required')} onClose={close}>
      {(coupon) => <CouponForm coupon={coupon} now={now} onClose={close} />}
    </ListItem>
  )
}
