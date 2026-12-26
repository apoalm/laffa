import { zodResolver } from '@hookform/resolvers/zod'
import { MY_STORE_KEY, openZonesQuery, saveStoreDetails } from '@laffa/api'
import { nameIn, priceText, storeDetailsSchema } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { SelectField } from '@laffa/ui/components/select-field'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { showFirstError } from '../../../lib/show-first-error'
import { useChange } from '../../dashboard/use-change'
import { useUnsaved } from '../../dashboard/use-unsaved'
import { useMyStore } from '../shell/my-store'
import { SAVE_FORM, SaveBar } from './save-bar'
import { StorePhotos } from './store-photos'

type Fields = z.input<typeof storeDetailsSchema>
type Values = z.output<typeof storeDetailsSchema>

export function StoreDetails() {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const client = useSupabase()
  const store = useMyStore()
  const { data: zones = [] } = useQuery(openZonesQuery(client, store.centerId))
  const [isWaiting, setIsWaiting] = useState(false)

  const { control, register, setValue, getValues, reset, handleSubmit, formState } = useForm<Fields, unknown, Values>({
    resolver: zodResolver(storeDetailsSchema),
    shouldFocusError: false,
    defaultValues: {
      name: store.name,
      nameEn: store.nameEn ?? '',
      description: store.description ?? '',
      descriptionEn: store.descriptionEn ?? '',
      phone: store.phone,
      address: store.address,
      zoneId: store.zoneId,
      minOrder: store.minOrderCents > 0 ? priceText(store.minOrderCents) : '',
      logoPath: store.logoPath,
      coverPath: store.coverPath,
    },
  })
  const { errors } = formState
  const { zoneId, logoPath = null, coverPath = null, name = '' } = useWatch({ control })
  const photo = (field: 'logoPath' | 'coverPath') => (paths: string[] | null) => {
    setIsWaiting(false)
    setValue(field, paths?.[0] ?? null, { shouldDirty: true })
  }
  const logo = usePhotoUpload({ kinds: ['store_logo'], hasPaths: Boolean(store.logoPath), onChange: photo('logoPath') })
  const cover = usePhotoUpload({ kinds: ['store_cover'], hasPaths: Boolean(store.coverPath), onChange: photo('coverPath') })
  const isUploading = logo.status === 'running' || cover.status === 'running'

  const unsaved = useUnsaved(formState.isDirty || isUploading)
  const save = useChange(MY_STORE_KEY, (values: Values) => saveStoreDetails(client, store.id, values))
  const submit = handleSubmit(
    (values) =>
      save.mutate(values, {
        onSuccess() {
          reset(getValues())
          toast.success(t('common.saved'))
        },
      }),
    showFirstError,
  )
  const pair = 'grid gap-4 lg:grid-cols-2'

  return (
    <form
      method="post"
      noValidate
      className={SAVE_FORM}
      onSubmit={(event) => {
        event.preventDefault()
        setIsWaiting(isUploading)
        if (!isUploading && !save.isPending) void submit(event)
      }}
    >
      <fieldset disabled={save.isPending} className="contents">
        <Card className="flex flex-col gap-4">
          <StorePhotos
            store={{ section: store.section, name }}
            cover={{ path: coverPath, upload: cover }}
            logo={{ path: logoPath, upload: logo }}
            error={isWaiting && <FieldError id="photos-error">{t('errors.photo_uploading')}</FieldError>}
          />
          <div className={pair}>
            <Field label={t('application.store.name')} error={fieldError(errors.name)}>
              <Input autoComplete="off" {...register('name')} />
            </Field>
            <Field label={t('merchant.items.nameEn')} optionalLabel={t('common.optional')} error={fieldError(errors.nameEn)}>
              <Input autoComplete="off" {...register('nameEn')} />
            </Field>
          </div>
          <div className={pair}>
            <Field label={t('merchant.store.description')} optionalLabel={t('common.optional')} error={fieldError(errors.description)}>
              <Textarea {...register('description')} />
            </Field>
            <Field label={t('merchant.store.descriptionEn')} optionalLabel={t('common.optional')} error={fieldError(errors.descriptionEn)}>
              <Textarea {...register('descriptionEn')} />
            </Field>
          </div>
          <div className={pair}>
            <Field label={t('application.store.phone')} error={fieldError(errors.phone)}>
              <Input type="tel" dir="ltr" autoComplete="off" {...register('phone')} />
            </Field>
            <Field label={t('application.place.zone')} error={fieldError(errors.zoneId)}>
              <SelectField
                value={zoneId}
                onChange={(next) => setValue('zoneId', next, { shouldDirty: true, shouldValidate: formState.isSubmitted })}
                options={zones.map((zone) => ({ value: zone.id, label: nameIn(locale, zone) }))}
                placeholder={t('application.place.zonePick')}
                title={t('application.place.zone')}
                closeLabel={t('common.close')}
              />
            </Field>
          </div>
          <Field label={t('application.place.address')} error={fieldError(errors.address)}>
            <Input autoComplete="off" {...register('address')} />
          </Field>
          <Field
            label={t('merchant.store.minOrder')}
            optionalLabel={t('common.optional')}
            hint={t('merchant.store.minOrderHint')}
            error={fieldError(errors.minOrder)}
          >
            <UnitInput unit={t('common.currency')} {...register('minOrder')} />
          </Field>
        </Card>
      </fieldset>
      <Card>
        <dl className="-mt-2.5">
          {(
            [
              [t('application.store.section'), store.section],
              [t('application.center.label'), store.center],
            ] as const
          ).map(
            ([label, value]) =>
              value && (
                <div key={label} className="flex justify-between gap-4 border-b border-sand-200 py-2.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-end font-semibold">{nameIn(locale, value)}</dd>
                </div>
              ),
          )}
        </dl>
        <p className="pt-2.5 text-hint text-muted-foreground">{t('merchant.store.fixed')}</p>
      </Card>
      <SaveBar pending={save.isPending} />
      {unsaved.sheet}
    </form>
  )
}
