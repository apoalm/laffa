import { zodResolver } from '@hookform/resolvers/zod'
import {
  type Governorate,
  myApplicationQuery,
  type Section,
  type SentApplication,
  submitApplication,
  type Trade,
} from '@laffa/api'
import { AppError, type AppErrorCode, type Application, applicationSchema, joinList, nameIn, type PartnerRole } from '@laffa/shared'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { Button } from '@laffa/ui/components/button'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { Notice } from '@laffa/ui/components/notice'
import { SelectField } from '@laffa/ui/components/select-field'
import { TradePicker } from '@laffa/ui/components/trade-picker'
import { refreshSession } from '@laffa/web-core/auth/session'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { Camera, IdCard } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useController, useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormCard } from '../../components/form-card'
import { usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { showFirstError } from '../../lib/show-first-error'
import { type ApplicationValues, clearDraft, readDraft, saveDraft } from './application-draft'
import { PhotoField } from './photo-field'

export type ApplicationChoices = { places: Governorate[]; sections: Section[]; trades: Trade[] }

type ApplicationFormProps = {
  userId: string
  role: PartnerRole
  /** Null before the first time. */
  sent: SentApplication | null
  choices: ApplicationChoices
  supportPhone: string | null
  /** Below the fields, such as the way out. */
  children: ReactNode
}

/** Where the form shows what the database refuses. Everything else is shown above the button. */
const FIELD_OF_ERROR: Partial<Record<AppErrorCode, keyof Application>> = {
  center_not_available: 'centerId',
  section_not_available: 'sectionId',
  zone_not_available: 'zoneId',
  trades_missing: 'tradeIds',
  store_name_invalid: 'storeName',
  store_phone_invalid: 'storePhone',
  store_address_invalid: 'storeAddress',
}

export function ApplicationForm({ userId, role, sent, choices, supportPhone, children }: ApplicationFormProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [formError, setFormError] = useState<AppErrorCode | null>(null)

  const [defaultValues] = useState((): ApplicationValues => {
    // A draft is newer than what was sent, and it is the whole form: what is missing in it was taken away.
    const start = readDraft(userId, role) ?? sent?.values ?? {}
    // A trade that was hidden since is not on the page, so nobody could take it away there.
    return { ...start, tradeIds: start.tradeIds?.filter((id) => choices.trades.some((trade) => trade.id === id)) }
  })
  const form = useForm<ApplicationValues, unknown, Application>({
    resolver: useMemo(() => zodResolver(applicationSchema(role)), [role]),
    defaultValues,
    shouldFocusError: false,
  })
  const { control, setValue, setError, clearErrors } = form
  const { errors } = form.formState
  const values = useWatch({ control })
  const { field: center } = useController({ name: 'centerId', control })
  const { field: section } = useController({ name: 'sectionId', control })
  const { field: zone } = useController({ name: 'zoneId', control })
  const { field: trades } = useController({ name: 'tradeIds', control })

  useEffect(() => {
    saveDraft(userId, role, values as ApplicationValues)
  }, [userId, role, values])

  const change = <Name extends keyof Application>(name: Name, value: Application[Name] | undefined) => {
    setValue(name, value as never)
    clearErrors(name)
  }

  const send = useMutation({
    async mutationFn(application: Application) {
      await submitApplication(client, userId, application)
      // Known without asking: the page must not wait for another request, which could fail.
      const { queryKey } = myApplicationQuery(client, userId)
      queryClient.setQueryData(queryKey, { isWaiting: true, rejectionReason: null, values: application })
      clearDraft(userId)
      if (sent) {
        await refreshSession(queryClient)
        await router.invalidate()
      }
    },
    onError(error) {
      const code = error instanceof AppError ? error.code : 'unknown'
      const name = FIELD_OF_ERROR[code]
      if (name) setError(name, { message: code }, { shouldFocus: true })
      else setFormError(code)
    },
  })

  const isMerchant = role === 'merchant'
  // A store has to be in an area, so a center without one cannot take it.
  const centers = choices.places.flatMap((governorate) =>
    governorate.centers
      .filter(({ zones }) => !isMerchant || zones.length > 0)
      .map((place) => ({ ...place, label: joinList(locale, [nameIn(locale, place), nameIn(locale, governorate)]) })),
  )
  const chosenCenter = centers.find(({ id }) => id === center.value)
  const sections = choices.sections.filter(({ id, kind }) => kind === 'products' && chosenCenter?.sectionIds.includes(id))

  function changeCenter(id: number) {
    const next = centers.find((place) => place.id === id)
    change('centerId', id)
    if (!next?.zones.some((place) => place.id === zone.value)) change('zoneId', undefined)
    if (!next?.sectionIds.includes(section.value ?? 0)) change('sectionId', undefined)
  }

  const front = usePhotoUpload({
    kinds: ['id_card'],
    hasPaths: Boolean(defaultValues.frontPath),
    onChange: (paths) => change('frontPath', paths?.[0]),
  })
  const back = usePhotoUpload({
    kinds: ['id_card'],
    hasPaths: Boolean(defaultValues.backPath),
    onChange: (paths) => change('backPath', paths?.[0]),
  })
  const selfie = usePhotoUpload({
    // Customers see the photo of a craftsman, and they cannot open a private one.
    kinds: role === 'craftsman' ? ['selfie', 'craftsman_photo'] : ['selfie'],
    hasPaths: Boolean(defaultValues.selfiePath),
    onChange(paths) {
      change('selfiePath', paths?.[0])
      change('photoPath', paths?.[1])
    },
  })
  const isUploading = [front, back, selfie].some(({ status }) => status === 'running')

  const submit = form.handleSubmit((application) => send.mutate(application), showFirstError)

  const centerField = (
    <Field label={t('application.center.label')} error={fieldError(errors.centerId)}>
      <SelectField
        ref={center.ref}
        value={center.value}
        onChange={changeCenter}
        options={centers.map(({ id, label }) => ({ value: id, label }))}
        placeholder={t('application.center.pick')}
        title={t('application.center.label')}
        closeLabel={t('common.close')}
      />
    </Field>
  )

  const reason = sent?.rejectionReason && (
    <Notice tone="error" title={t('application.rejected.title')}>
      <bdi>{sent.rejectionReason}</bdi>
    </Notice>
  )

  if (centers.length === 0) {
    return (
      <>
        {reason}
        <Notice tone="info">{t('application.center.none')}</Notice>
        {/* After a rejection it is among the children already. */}
        {!sent && <SupportButton phone={supportPhone} />}
        {children}
      </>
    )
  }

  return (
    <form
      method="post"
      noValidate
      // The browser scrolls to a focused field, and must not leave it behind the bar at the bottom.
      className="flex flex-1 flex-col gap-3 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32"
      onSubmit={(event) => {
        event.preventDefault()
        setFormError(isUploading ? 'photo_uploading' : null)
        if (!isUploading && !send.isPending) void submit(event)
      }}
    >
      {reason}

      {isMerchant && (
        <>
          <FormCard title={t('application.store.title')}>
            <Field label={t('application.store.name')} error={fieldError(errors.storeName)}>
              <Input autoComplete="off" {...form.register('storeName')} />
            </Field>
            <Field label={t('application.store.phone')} error={fieldError(errors.storePhone)}>
              <Input dir="ltr" type="tel" autoComplete="tel" className="rtl:text-end" {...form.register('storePhone')} />
            </Field>
          </FormCard>
          <FormCard title={t('application.place.title')}>
            {centerField}
            <Field label={t('application.store.section')} error={fieldError(errors.sectionId)}>
              <SelectField
                ref={section.ref}
                disabled={!chosenCenter}
                value={section.value}
                onChange={(id) => change('sectionId', id)}
                options={sections.map((item) => ({ value: item.id, label: nameIn(locale, item) }))}
                placeholder={t('application.store.sectionPick')}
                title={t('application.store.section')}
                closeLabel={t('common.close')}
              />
            </Field>
            <Field label={t('application.place.zone')} error={fieldError(errors.zoneId)}>
              <SelectField
                ref={zone.ref}
                disabled={!chosenCenter}
                value={zone.value}
                onChange={(id) => change('zoneId', id)}
                options={(chosenCenter?.zones ?? []).map((item) => ({ value: item.id, label: nameIn(locale, item) }))}
                placeholder={t('application.place.zonePick')}
                title={t('application.place.zone')}
                closeLabel={t('common.close')}
              />
            </Field>
            <Field label={t('application.place.address')} hint={t('application.place.addressHint')} error={fieldError(errors.storeAddress)}>
              <Input autoComplete="off" {...form.register('storeAddress')} />
            </Field>
          </FormCard>
          <p className="px-1 text-hint text-muted-foreground">{t('application.later')}</p>
        </>
      )}

      {role === 'craftsman' && (
        <FormCard title={t('application.trades.title')} hint={t('application.trades.hint')}>
          <TradePicker
            label={t('application.trades.title')}
            trades={choices.trades.map((item) => ({ id: item.id, label: nameIn(locale, item), icon: item.icon }))}
            value={trades.value ?? []}
            onChange={(ids) => change('tradeIds', ids)}
            aria-describedby={errors.tradeIds && 'trades-error'}
          />
          {errors.tradeIds && <FieldError id="trades-error">{fieldError(errors.tradeIds as never) ?? ''}</FieldError>}
        </FormCard>
      )}

      {!isMerchant && (
        <>
          <FormCard title={t(role === 'driver' ? 'application.center.titleDriver' : 'application.center.titleCraftsman')}>
            {centerField}
          </FormCard>
          <FormCard
            title={t('application.photos.title')}
            hint={t(role === 'driver' ? 'application.photos.hintDriver' : 'application.photos.hintCraftsman')}
          >
            <PhotoField
              label={t('application.photos.front')}
              hint={t('upload.pick')}
              icon={IdCard}
              upload={front}
              path={values.frontPath}
              error={fieldError(errors.frontPath)}
            />
            <PhotoField
              label={t('application.photos.back')}
              hint={t('upload.pick')}
              icon={IdCard}
              upload={back}
              path={values.backPath}
              error={fieldError(errors.backPath)}
            />
            <PhotoField
              label={t('application.photos.selfie')}
              hint={t(role === 'driver' ? 'application.photos.selfieDriver' : 'application.photos.selfieCraftsman')}
              icon={Camera}
              upload={selfie}
              path={values.selfiePath}
              error={fieldError(errors.selfiePath ?? errors.photoPath)}
            />
          </FormCard>
        </>
      )}

      {children}

      <div className="sticky bottom-0 -mx-5 mt-auto flex flex-col gap-2 border-t bg-card px-5 py-3">
        {formError && <FieldError id="application-error">{t(`errors.${formError}`)}</FieldError>}
        <Button type="submit" block loading={send.isPending}>
          {t(sent ? 'application.submitAgain' : 'application.submit')}
        </Button>
      </div>
    </form>
  )
}
