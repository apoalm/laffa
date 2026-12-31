import { zodResolver } from '@hookform/resolvers/zod'
import { complaintsAboutQuery, type Governorate, type Partner, PARTNERS_KEY, placesQuery, setCraftsmanTerms, SUBSCRIPTIONS_KEY, type Trade, tradesQuery } from '@laffa/api'
import { AppError, type CraftsmanTerms, craftsmanTermsSchema, formatNumber, formatShortDay, joinList, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { SelectField } from '@laffa/ui/components/select-field'
import { toast } from '@laffa/ui/components/toaster'
import { TradePicker } from '@laffa/ui/components/trade-picker'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import { useController, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { useNow } from '../../../lib/use-now'
import { usePastDay } from '../../../lib/use-past-day'
import { DetailPart, Facts } from '../../dashboard/detail'
import { lastDayOf, useSubscriptionPrice } from '../subscriptions/subscription-look'
import { PartnerDetail, PartnerFacts, PartnerPhotos } from './partner-detail'
import { type PartnerViews, PartnerTabs, shownOf } from './partner-tabs'
import { StatusActions } from './status-actions'
import { isOutdated } from './use-review'

type TermsText = Partial<z.input<typeof craftsmanTermsSchema>>
type TermsFormProps = { id: string; partner: Partner; places: Governorate[]; trades: Trade[]; onSave(terms: CraftsmanTerms): Promise<unknown> }

/** Where a craftsman works, and at what. Both are saved at once. */
function TermsForm({ id, partner, places, trades, onSave }: TermsFormProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const hintId = useId()
  const errorId = useId()
  const own = partner.trades.map((trade) => trade.id)
  const { control, handleSubmit, setError, clearErrors, formState } = useForm<TermsText, unknown, CraftsmanTerms>({
    resolver: zodResolver(craftsmanTermsSchema) as never,
    defaultValues: { centerId: partner.center?.id, tradeIds: own },
  })
  const { field: center } = useController({ name: 'centerId', control })
  const { field: chosen } = useController({ name: 'tradeIds', control })
  const centers = places.flatMap((governorate) =>
    governorate.centers.map((place) => ({ value: place.id, label: joinList(locale, [nameIn(locale, place), nameIn(locale, governorate)]) })),
  )
  const tradesError = fieldError(formState.errors.tradeIds as Parameters<typeof fieldError>[0])
  const save = handleSubmit(async (terms) => {
    try {
      await onSave(terms)
    } catch (error) {
      const code = error instanceof AppError ? error.code : 'unknown'
      if (code === 'center_not_available') setError('centerId', { message: code }, { shouldFocus: true })
      else if (code === 'trades_missing') setError('tradeIds', { message: code })
      else toast.error(t(`errors.${code}`))
    }
  })
  return (
    <form id={id} method="post" noValidate onSubmit={(event) => void save(event)} className="flex flex-col gap-4 [&_button]:scroll-mb-32">
      <Field label={t('admin.partners.center')} error={fieldError(formState.errors.centerId)}>
        <SelectField
          ref={center.ref}
          value={center.value}
          onChange={(next) => {
            center.onChange(next)
            clearErrors('centerId')
          }}
          options={centers}
          placeholder={t('application.center.pick')}
          title={t('admin.partners.center')}
          closeLabel={t('common.close')}
        />
      </Field>
      <div className="flex flex-col gap-2">
        <div>
          <p aria-hidden className="text-small font-semibold">
            {t('admin.partners.terms.trades')}
          </p>
          <p id={hintId} className="text-hint text-muted-foreground">
            {t('admin.partners.terms.tradesHint')}
          </p>
        </div>
        <TradePicker
          label={t('admin.partners.terms.trades')}
          // One that was hidden since stays with whoever has it.
          trades={trades.filter((trade) => trade.isActive || own.includes(trade.id)).map((trade) => ({ id: trade.id, label: nameIn(locale, trade), icon: trade.icon }))}
          value={chosen.value ?? []}
          onChange={(next) => {
            chosen.onChange(next)
            clearErrors('tradeIds')
          }}
          aria-describedby={tradesError ? errorId : hintId}
        />
        {tradesError && <FieldError id={errorId}>{tradesError}</FieldError>}
      </div>
    </form>
  )
}

/** What a craftsman did so far, and the way to their subscription. */
function CraftsmanFacts({ partner: { id, craftsman } }: { partner: Partner }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const pastDay = usePastDay()
  const price = useSubscriptionPrice()
  const { data: complaints } = useQuery(complaintsAboutQuery(useSupabase(), id))
  if (!craftsman) return null
  const { subscription, jobs } = craftsman
  const state =
    subscription &&
    (subscription.status === 'expired'
      ? t('admin.subscriptions.stoppedOn', { day: pastDay(subscription.endsAt) })
      : price === null
        ? t('admin.subscriptions.noPriceYet')
        : `${t('admin.subscriptions.until')} ${formatShortDay(lastDayOf(subscription), now, locale)}`)
  return (
    <Facts
      facts={[
        [
          t('admin.partners.subscription'),
          state && (
            <Link
              key="subscription"
              to="/admin/subscriptions/$craftsmanId"
              params={{ craftsmanId: id }}
              className="text-orange-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {state}
            </Link>
          ),
        ],
        [t('admin.partners.complaints'), complaints !== undefined && formatNumber(complaints, locale)],
        [t('admin.partners.jobs'), formatNumber(jobs, locale)],
      ]}
    />
  )
}

/** An approved craftsman: where they work and at what, and whether they may work at all. */
export function CraftsmanTermsPanel({ partner, seenAt, views, onClose }: { partner: Partner; seenAt: number; views: PartnerViews; onClose(): void }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const isWide = useIsWide()
  const formId = useId()
  const queries = useQueries({ queries: [placesQuery(client), tradesQuery(client)] })
  const [places, trades] = queries
  const failed = queries.find((query) => query.isError && !query.data)
  const readAgain = () => void Promise.all([PARTNERS_KEY, SUBSCRIPTIONS_KEY].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  const save = useMutation({
    mutationFn: (terms: CraftsmanTerms) => setCraftsmanTerms(client, partner.id, terms),
    onSuccess() {
      toast.success(t('common.saved'))
      readAgain()
    },
    onError: (error) => isOutdated(error) && readAgain(),
  })
  const isReady = places.data && trades.data
  const saveButton = isReady && (
    <Button type="submit" form={formId} loading={save.isPending} className="flex-1">
      {t('common.save')}
    </Button>
  )
  const status = <StatusActions partner={partner} />
  return (
    <PartnerDetail
      partner={partner}
      onClose={onClose}
      footer={
        shownOf(partner, views) !== 'details' ? undefined : isWide ? (
          <div className="flex gap-3">
            {saveButton}
            {status}
          </div>
        ) : (
          saveButton && <div className="flex">{saveButton}</div>
        )
      }
    >
      <PartnerTabs partner={partner} views={views}>
        <PartnerFacts partner={partner} seenAt={seenAt} />
        <DetailPart>
          {isReady ? (
            <TermsForm id={formId} partner={partner} places={places.data} trades={trades.data} onSave={save.mutateAsync} />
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
        <CraftsmanFacts partner={partner} />
        <PartnerPhotos partner={partner} />
        {!isWide && <div className="flex flex-col">{status}</div>}
      </PartnerTabs>
    </PartnerDetail>
  )
}
