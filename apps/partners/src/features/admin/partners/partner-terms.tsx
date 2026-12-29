import { zodResolver } from '@hookform/resolvers/zod'
import { type ChatFilter, type Governorate, type Partner, PARTNERS_KEY, placesQuery, platformSettingsQuery, setPartnerTerms } from '@laffa/api'
import {
  AppError,
  type AppErrorCode,
  cairoLastDayOf,
  formatPercent,
  joinList,
  nameIn,
  type PartnerTerms,
  type PartnerTermsValues,
  termsSchema,
} from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { RadioGroup, RadioGroupItem } from '@laffa/ui/components/radio-group'
import { SelectField } from '@laffa/ui/components/select-field'
import { Tabs } from '@laffa/ui/components/tabs'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'
import { useId, useMemo } from 'react'
import { useController, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { DetailPart } from '../../dashboard/detail'
import { PartnerDetail, PartnerFacts, partnerName, PartnerPhotos } from './partner-detail'
import { PharmacyChats } from './pharmacy-chats'
import { StatusActions } from './status-actions'
import { isOutdated } from './use-review'

const FIELD_OF_ERROR: Partial<Record<AppErrorCode, keyof PartnerTermsValues>> = {
  center_not_available: 'centerId',
  section_not_available: 'centerId',
  zone_not_available: 'zoneId',
  commission_invalid: 'commission',
  date_invalid: 'freeUntil',
}

function valuesOf({ center, store, freeUntil }: Partner): PartnerTermsValues {
  return {
    centerId: center?.id,
    zoneId: store?.zone.id,
    ownCommission: store?.commissionBps != null,
    commission: store?.commissionBps != null ? formatPercent(store.commissionBps) : '',
    freeUntil: freeUntil ? cairoLastDayOf(freeUntil) : '',
  }
}

type TermsFormProps = {
  id: string
  partner: Partner
  places: Governorate[]
  defaultCommissionBps: number
  onSave(terms: PartnerTerms): Promise<unknown>
}

function TermsForm({ id, partner, places, defaultCommissionBps, onSave }: TermsFormProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const { role, store } = partner
  const form = useForm<PartnerTermsValues, unknown, PartnerTerms>({
    resolver: useMemo(() => zodResolver(termsSchema(role)), [role]),
    defaultValues: valuesOf(partner),
  })
  const { control, setValue, clearErrors, setError } = form
  const { errors } = form.formState
  const { field: center } = useController({ name: 'centerId', control })
  const { field: zone } = useController({ name: 'zoneId', control })
  const { field: ownCommission } = useController({ name: 'ownCommission', control })

  // Where the store already is stays possible, also if it has closed since.
  const zonesOf = (place: Governorate['centers'][number]) => place.zones.filter(({ id, isActive }) => isActive || id === store?.zone.id)
  const centers = places.flatMap((governorate) =>
    governorate.centers
      .filter(
        (place) => !store || place.id === partner.center?.id || (place.sectionIds.includes(store.section.id) && zonesOf(place).length > 0),
      )
      .map((place) => ({ ...place, label: joinList(locale, [nameIn(locale, place), nameIn(locale, governorate)]) })),
  )
  const chosen = centers.find((place) => place.id === center.value)

  const save = form.handleSubmit(async (terms) => {
    // A day that was not touched keeps its exact moment.
    const isSameDay = partner.freeUntil !== null && form.getValues('freeUntil') === cairoLastDayOf(partner.freeUntil)
    try {
      await onSave(isSameDay ? { ...terms, freeUntil: partner.freeUntil } : terms)
    } catch (error) {
      const code = error instanceof AppError ? error.code : 'unknown'
      const name = FIELD_OF_ERROR[code]
      if (name) setError(name, { message: code }, { shouldFocus: true })
      else toast.error(t(`errors.${code}`))
    }
  })

  return (
    <form
      id={id}
      method="post"
      noValidate
      // A focused field must not end up behind the bar at the bottom of a phone.
      className="flex flex-col gap-4 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32"
      onSubmit={(event) => void save(event)}
    >
      <div className={store ? 'grid gap-4 lg:grid-cols-2' : undefined}>
        <Field label={t('admin.partners.center')} error={fieldError(errors.centerId)}>
          <SelectField
            ref={center.ref}
            value={center.value}
            onChange={(next) => {
              if (next === center.value) return
              center.onChange(next)
              setValue('zoneId', undefined)
              clearErrors(['centerId', 'zoneId'])
            }}
            options={centers.map((place) => ({ value: place.id, label: place.label }))}
            placeholder={t('application.center.pick')}
            title={t('admin.partners.center')}
            closeLabel={t('common.close')}
          />
        </Field>
        {store && (
          <Field label={t('admin.partners.zone')} error={fieldError(errors.zoneId)}>
            <SelectField
              ref={zone.ref}
              value={zone.value}
              onChange={(next) => {
                zone.onChange(next)
                clearErrors('zoneId')
              }}
              options={(chosen ? zonesOf(chosen) : []).map((item) => ({ value: item.id, label: nameIn(locale, item) }))}
              placeholder={t('application.place.zonePick')}
              title={t('admin.partners.zone')}
              closeLabel={t('common.close')}
            />
          </Field>
        )}
      </div>
      {store ? (
        <>
          <RadioGroup
            title={t('admin.partners.terms.commission')}
            value={ownCommission.value ? 'own' : 'default'}
            onValueChange={(next) => ownCommission.onChange(next === 'own')}
            className="border-0 p-0 shadow-none"
          >
            <RadioGroupItem value="default">
              {t('admin.partners.terms.commissionDefault', { percent: formatPercent(defaultCommissionBps) })}
            </RadioGroupItem>
            <RadioGroupItem value="own">{t('admin.partners.terms.commissionOwn')}</RadioGroupItem>
          </RadioGroup>
          {ownCommission.value && (
            <Field label={t('admin.partners.terms.commissionValue')} error={fieldError(errors.commission)}>
              <UnitInput unit="%" {...form.register('commission')} />
            </Field>
          )}
        </>
      ) : (
        <Field
          label={t('admin.partners.terms.freeUntil')}
          hint={role === 'driver' ? t('admin.partners.terms.freeUntilHint') : undefined}
          error={fieldError(errors.freeUntil)}
        >
          <Input type="date" dir="ltr" {...form.register('freeUntil')} />
        </Field>
      )}
    </form>
  )
}

/** The chats of a pharmacy, in the place of its terms. */
export type ChatsView = { isShown: boolean; filter: ChatFilter; onShow(isShown: boolean): void; onFilter(filter: ChatFilter): void }

/** An approved partner: where they work and what they pay, and whether they may work at all. */
export function PartnerTermsPanel({ partner, seenAt, chats, onClose }: { partner: Partner; seenAt: number; chats: ChatsView; onClose(): void }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const isWide = useIsWide()
  const formId = useId()
  const queries = useQueries({ queries: [placesQuery(client), platformSettingsQuery(client)] })
  const [places, settings] = queries
  const failed = queries.find((query) => query.isError && !query.data)

  const save = useMutation({
    mutationFn: (terms: PartnerTerms) => setPartnerTerms(client, partner.id, terms),
    onSuccess() {
      toast.success(t('common.saved'))
      void queryClient.invalidateQueries({ queryKey: PARTNERS_KEY })
    },
    onError(error) {
      if (isOutdated(error)) void queryClient.invalidateQueries({ queryKey: PARTNERS_KEY })
    },
  })

  const isReady = places.data && settings.data
  const saveButton = isReady && (
    <Button type="submit" form={formId} loading={save.isPending} className="flex-1">
      {t('common.save')}
    </Button>
  )
  const status = <StatusActions partner={partner} />
  const pharmacy = partner.store?.takesPrescriptions ? partner.store : null
  const isChats = pharmacy !== null && chats.isShown
  const content = (
    <>
      {isChats && pharmacy && <PharmacyChats storeId={pharmacy.id} filter={chats.filter} onFilter={chats.onFilter} />}
      {/* It stays, or a look at the chats would lose what was typed. */}
      <div hidden={isChats} className={isChats ? undefined : 'contents'}>
      <PartnerFacts partner={partner} seenAt={seenAt} />
      <DetailPart>
        {isReady ? (
          <TermsForm
            id={formId}
            partner={partner}
            places={places.data}
            defaultCommissionBps={settings.data.default_commission_bps}
            onSave={save.mutateAsync}
          />
        ) : failed ? (
          <LoadFailed
            error={failed.error}
            isRetrying={queries.some((query) => query.isFetching)}
            onRetry={() => void Promise.all(queries.filter((query) => query.isError).map((query) => query.refetch()))}
          />
        ) : (
          <Loading rows={1} />
        )}
      </DetailPart>
      <PartnerPhotos partner={partner} />
      {!isWide && <div className="flex flex-col">{status}</div>}
      </div>
    </>
  )
  return (
    <PartnerDetail
      partner={partner}
      onClose={onClose}
      footer={
        isChats ? undefined : isWide ? (
          <div className="flex gap-3">
            {saveButton}
            {status}
          </div>
        ) : (
          saveButton && <div className="flex">{saveButton}</div>
        )
      }
    >
      {pharmacy ? (
        <Tabs
          isEven
          label={partnerName(partner)}
          value={isChats ? 'chats' : 'details'}
          tabs={[{ value: 'details', label: t('admin.partners.chats.details') }, { value: 'chats', label: t('admin.partners.chats.tab') }]}
          onChange={(next) => chats.onShow(next === 'chats')}
          className="flex flex-col gap-4 pt-4"
        >
          {content}
        </Tabs>
      ) : (
        content
      )}
    </PartnerDetail>
  )
}
