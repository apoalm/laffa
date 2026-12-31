import { zodResolver } from '@hookform/resolvers/zod'
import type { Address, Zone } from '@laffa/api'
import { addressSchema, type AddressValues, formatPhone, formatPrice, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { PhoneInput } from '@laffa/ui/components/phone-input'
import { SelectField } from '@laffa/ui/components/select-field'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Check, Navigation } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { type Resolver, useController, useForm, type UseFormReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { LABELS, type LabelKind, useLabelKind } from './address-text'
import { type Coordinates, useShareLocation } from './use-share-location'

/** The fields as they stand, valid or not. */
export type AddressText = {
  label: string
  zoneId: number | null
  street: string
  landmark: string
  floor: string
  phone: string
  location: Coordinates | null
}

/** The field already says +20. */
const phoneText = (phone: string | null | undefined) => (phone ? formatPhone(phone).replace(/^\+20 /, '') : '')

export const textOf = (address: Address): AddressText => ({
  label: address.label,
  zoneId: address.zone ? address.zoneId : null,
  street: address.street,
  landmark: address.landmark ?? '',
  floor: address.floor ?? '',
  phone: phoneText(address.phone),
  location: address.location,
})

/** A new address starts with what is known already. */
export const newAddress = (label: string, zoneId: number | null, phone: string | null | undefined): AddressText => ({
  label, zoneId, street: '', landmark: '', floor: '', phone: phoneText(phone), location: null,
})

export type AddressForm = UseFormReturn<AddressText, unknown, AddressValues>

export const useAddressForm = (defaultValues: AddressText): AddressForm =>
  useForm<AddressText, unknown, AddressValues>({
    // An empty area is a mistake that the schema names.
    resolver: zodResolver(addressSchema) as unknown as Resolver<AddressText, unknown, AddressValues>,
    defaultValues,
  })

function LabelField({ form }: { form: AddressForm }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const kindOf = useLabelKind()
  // Not worked out from the text: somebody who types "Home 2" passes by "Home".
  const [kind, setKind] = useState<LabelKind>(() => kindOf(form.getValues('label')))
  return (
    <div className="flex flex-col gap-2">
      <span aria-hidden className="text-small font-semibold">
        {t('address.label')}
      </span>
      <ChoiceRow
        look="chips"
        label={t('address.label')}
        value={kind}
        onChange={(next) => {
          setKind(next)
          form.setValue('label', next === 'other' ? '' : t(`address.${next}`), { shouldDirty: true })
          form.clearErrors('label')
        }}
        options={[...LABELS, 'other' as const].map((value) => ({ value, label: t(`address.${value}`) }))}
      />
      {kind === 'other' && (
        <Field label={t('address.label')} hideLabel error={fieldError(form.formState.errors.label)}>
          <Input maxLength={40} {...form.register('label')} />
        </Field>
      )}
    </div>
  )
}

function ZoneField({ form, zones }: { form: AddressForm; zones: readonly Zone[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const { field, fieldState } = useController({ control: form.control, name: 'zoneId' })
  const open = zones.filter(({ isActive }) => isActive)
  const { setValue } = form
  const savedLocation = form.formState.defaultValues?.location
  // It closed while the page was open.
  const isGone = field.value !== null && !open.some(({ id }) => id === field.value)
  useEffect(() => {
    if (isGone) setValue('zoneId', null)
  }, [isGone, setValue])
  return (
    <Field label={t('address.zone')} error={fieldError(fieldState.error)}>
      <SelectField
        ref={field.ref}
        value={field.value}
        onBlur={field.onBlur}
        onChange={(zoneId) => {
          setValue('zoneId', zoneId, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
          // The place on the map was the one of the old area, unless they shared it just now.
          const { location } = form.getValues()
          if (location && location.latitude === savedLocation?.latitude && location.longitude === savedLocation?.longitude) setValue('location', null, { shouldDirty: true })
        }}
        options={open.map((zone) => ({ value: zone.id, label: nameIn(locale, zone), extra: formatPrice(zone.feeCents, locale) }))}
        placeholder={t('place.pickZone')}
        title={t('place.pickZone')}
        hint={t('place.feeHint')}
        closeLabel={t('common.close')}
      />
    </Field>
  )
}

/** Who has to find the address. */
export type Visitor = 'courier' | 'craftsman'

function LocationField({ form, visitor }: { form: AddressForm; visitor: Visitor }) {
  const { t } = useTranslation()
  const errorId = useId()
  const { field } = useController({ control: form.control, name: 'location' })
  const { state, share } = useShareLocation((location) => form.setValue('location', location, { shouldDirty: true }))
  const isSharing = state === 'sharing'
  return (
    <div className="flex flex-col gap-2">
      {field.value ? (
        <div role="status" className="flex min-h-12 items-center gap-2 rounded-xl bg-teal-50 ps-4 pe-2 text-small font-extrabold text-teal-700">
          <Check aria-hidden className="size-5 shrink-0" />
          {t('address.shared')}
          <Button type="button" variant="ghost" loading={isSharing} onClick={share} className="ms-auto min-h-11 px-3 text-small text-orange-600">
            {t('address.shareAgain')}
          </Button>
        </div>
      ) : (
        <>
          <Button type="button" variant="outline" block loading={isSharing} onClick={share}>
            {!isSharing && <Navigation aria-hidden />}
            {t(isSharing ? 'address.sharing' : 'address.share')}
            <Badge variant="closed">{t('common.optional')}</Badge>
          </Button>
          <p className="text-hint text-muted-foreground">{t(visitor === 'craftsman' ? 'address.shareHintCraft' : 'address.shareHint')}</p>
        </>
      )}
      {(state === 'denied' || state === 'failed') && (
        <FieldError id={errorId}>{t(state === 'denied' ? 'address.shareDenied' : 'address.shareFailed')}</FieldError>
      )}
    </div>
  )
}

/** The same in the cart and in the account. */
export function AddressFields({ form, zones, visitor = 'courier' }: { form: AddressForm; zones: readonly Zone[]; visitor?: Visitor }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const { register } = form
  const { errors } = form.formState
  return (
    <div className="flex flex-col gap-4">
      <LabelField form={form} />
      <ZoneField form={form} zones={zones} />
      <Field label={t('address.street')} error={fieldError(errors.street)}>
        <Input autoComplete="street-address" maxLength={200} {...register('street')} />
      </Field>
      <div className="grid grid-cols-2 items-start gap-3">
        <Field label={t('address.landmark')} error={fieldError(errors.landmark)}>
          <Input maxLength={200} {...register('landmark')} />
        </Field>
        <Field label={t('address.floor')} error={fieldError(errors.floor)}>
          <Input maxLength={100} {...register('floor')} />
        </Field>
      </div>
      <Field label={t('address.phone')} error={fieldError(errors.phone)}>
        <PhoneInput {...register('phone')} />
      </Field>
      <LocationField form={form} visitor={visitor} />
    </div>
  )
}
