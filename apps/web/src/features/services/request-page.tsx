import { type Center, townTradesQuery } from '@laffa/api'
import type { SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Wrench } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { Problem } from '../../components/problem'
import { useCustomer } from '../account/use-customer'
import { addressDraft } from '../address/address-draft'
import { useSaveAddress } from '../address/use-addresses'
import { usePlace } from '../place/use-place'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { ProblemStep } from './problem-step'
import { FreeVisit, RequestSummary, ReviewStep } from './request-summary'
import { serviceDraft } from './service-draft'
import { StepBar } from './step-parts'
import { TimeStep } from './time-step'
import { TradeStep } from './trade-step'
import { type Step, useRequest } from './use-request'
import { useServiceForm } from './use-service-form'

type StepLinks = {
  /** The step of the link, which may ask for more than is there. */
  step: Step
  tradeId: number | null
  /** `isCorrection`: the link was wrong, and is no page to come back to. */
  onStep(step: Step, isCorrection?: boolean): void
  /** To the step before this one. */
  onBack(step: Step): void
  onTrade(id: number): void
}

const Shell = ({ step, onBack, children }: { step?: Step; onBack?(): void; children: ReactNode }) => {
  const { t } = useTranslation()
  return (
    <ShopShell
      header={
        <TitleBar
          hasBack
          onBack={onBack}
          title={t('services.title')}
          subtitle={step && <span className="max-lg:text-purple-700">{t('services.step', { step })}</span>}
          below={step && <StepBar step={step} />}
        />
      }
      hasNav={false}
      hasCart={false}
      className={step ? 'flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:content-start lg:items-start lg:gap-6' : 'flex flex-col'}
    >
      {children}
    </ShopShell>
  )
}

type RequestFormProps = StepLinks & { customer: SessionProfile | null; center: Center; trades: Parameters<typeof useServiceForm>[0]['trades'] }

function RequestForm({ customer, center, trades, step: wanted, tradeId, onStep, onBack, onTrade }: RequestFormProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const form = useServiceForm({ customer, center, trades, tradeId })
  const { checkout, photos, request } = form
  /** The step whose button was pressed. Nobody is told what is missing before that. */
  const [asked, setAsked] = useState<Step | null>(null)
  // An answer may come when they are somewhere else, and nobody is pulled back for it.
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    return () => void (isHere.current = false)
  }, [])
  const { send, isPending, refusalOf } = useRequest({
    userId: customer?.id ?? null,
    onSent(orderId) {
      serviceDraft.clear()
      // The form is not a place to come back to: it would send the same again.
      if (isHere.current) void navigate({ to: '/orders/$orderId', params: { orderId }, replace: true })
    },
    onRefused: (step) => step !== 4 && isHere.current && onStep(step, true),
  })
  const saveAddress = useSaveAddress()
  const save = useMutation({
    mutationFn: (values: Parameters<typeof saveAddress>[1]) => saveAddress(customer?.id ?? '', values),
    onSuccess({ id }) {
      addressDraft.clear()
      if (!isHere.current) return
      checkout.choose(id)
      go(3)
    },
  })

  const isLoading = form.isUnclear && wanted > 2
  const step = Math.min(wanted, form.missing) as Step
  useEffect(() => {
    if (!isLoading && step !== wanted) onStep(step, true)
    // Only when one of the two changes, whatever the function is by then.
  }, [isLoading, step, wanted])
  const first = useRef(step)
  const isMoved = first.current !== step
  useEffect(() => {
    // From now on every step is one that they came to.
    if (isMoved) first.current = 0 as Step
  }, [isMoved])

  function go(next: Step) {
    setAsked(null)
    onStep(next)
  }
  function goOn() {
    if (step === 4) return request && send(request)
    setAsked(step)
    if (step === 2) {
      // They say so themselves. Nobody finds out later that a photo did not come along.
      if (photos.hasFailed) return
      if (checkout.isNew) return void checkout.form.handleSubmit((values) => form.problemOf('description') === undefined && save.mutate(values))()
    }
    if (form.missing > step) go((step + 1) as Step)
  }

  if (isLoading) {
    return (
      <Shell>
        <Loading />
      </Shell>
    )
  }
  const refusal = refusalOf(request)
  const isContact = refusal?.code === 'contact_not_allowed'
  const parts = { form, isAsked: asked === step, isMoved }
  return (
    <Shell step={step} onBack={step === 1 ? undefined : () => onBack(step)}>
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
        {step === 1 && <TradeStep {...parts} onTrade={onTrade} />}
        {step === 2 && <ProblemStep {...parts} isRefused={isContact} />}
        {step === 3 && <TimeStep {...parts} />}
        {step === 4 && <ReviewStep form={form} isMoved={isMoved} />}
      </div>
      <div className="contents lg:flex lg:flex-col lg:gap-4">
        {step === 4 ? <FreeVisit /> : <RequestSummary form={form} />}
        <BottomBar>
          {refusal?.step === step && !isContact && <Problem error={null} text={t(`errors.${refusal.code}`)} />}
          {step === 2 && checkout.isNew && save.isError && <Problem error={save.error} />}
          {step === 2 && !customer ? (
            <Button asChild block>
              <Link to="/login" search={{ redirect: `/services?step=2&trade=${tradeId}` }}>
                {t('services.guest.button')}
              </Link>
            </Button>
          ) : (
            <Button type="button" block loading={isPending || save.isPending || (step === 2 && (photos.isUploading || form.isUnclear))} onClick={goOn}>
              {step === 4 ? t('services.send') : t('auth.phone.submit')}
            </Button>
          )}
        </BottomBar>
      </div>
    </Shell>
  )
}

/** A request for a craftsman, in four steps. */
export function RequestPage(links: StepLinks) {
  const { t } = useTranslation()
  const { customer, isUnknown } = useCustomer()
  const { center } = usePlace()
  const trades = useQuery({ ...townTradesQuery(usePublicClient(), center?.id ?? 0), enabled: center !== null })
  if (isUnknown) return <ConnectionProblem />
  if (!trades.data || !center) {
    return (
      <Shell>
        {trades.isError ? <LoadFailed error={trades.error} isRetrying={trades.isFetching} onRetry={() => void trades.refetch()} /> : <Loading />}
      </Shell>
    )
  }
  if (trades.data.length === 0) {
    return (
      <Shell>
        <div className="flex flex-1 flex-col justify-center">
          <EmptyState icon={Wrench} title={t('services.trade.none')} description={t('services.trade.noneBody')} />
        </div>
      </Shell>
    )
  }
  // Nobody finds what somebody else wrote, and another town has other craftsmen and addresses.
  return <RequestForm key={`${customer?.id} ${center.id}`} {...links} customer={customer} center={center} trades={trades.data} />
}
