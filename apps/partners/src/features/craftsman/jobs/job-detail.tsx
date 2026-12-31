import { completeService, type CraftJob, craftActionsQuery, craftJobQuery, CRAFTING_KEY, isServiceOpen } from '@laffa/api'
import { AppError, formatPrice, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Notice } from '@laffa/ui/components/notice'
import { Sheet } from '@laffa/ui/components/sheet'
import { toast } from '@laffa/ui/components/toaster'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { WhenBadge } from '@laffa/web-core/components/when-badge'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Ban, Banknote, Check, CircleX, Clock, Headset, MessageSquareWarning, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Detail, Facts } from '../../dashboard/detail'
import { useChange } from '../../dashboard/use-change'
import { Box } from '../../orders/box'
import { Columns } from '../../orders/columns'
import { CustomerBox } from '../../orders/customer-box'
import { PayBox } from '../../orders/pay-box'
import { ReportCard } from '../../orders/report-card'
import { StepBar } from '../../orders/step-bar'
import { useCraftShift } from '../shift/shift'
import { endedText, jobState, useRequestName } from './job-state'
import { ProblemPhotos } from './problem-photos'
import { QuoteSheet } from './quote-sheet'
import { ReportSheet } from './report-sheet'

const STEPS = ['visit', 'price', 'work'] as const

/** From the visit to the end of the work, with one thing to do at a time. */
function UnderWay({ job, onChangePrice }: { job: CraftJob; onChangePrice(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { isHearing } = useCraftShift()
  const { quote, contact } = job
  const at = job.status === 'accepted' ? 0 : job.status === 'quoted' ? 1 : 2
  return (
    <>
      <StepBar steps={STEPS.map((step) => t(`craftsman.job.step.${step}`))} at={at} />
      {job.status === 'quoted' && (
        <Notice tone="info" icon={Clock} title={t('craftsman.job.waitingTitle')}>
          {t(isHearing ? 'craftsman.job.waitingBody' : 'craftsman.job.waitingBodySilent')}
        </Notice>
      )}
      {job.status === 'approved' && quote && (
        <PayBox title={t('craftsman.job.collect')} hint={t('craftsman.job.collectHint')} cents={quote.cents} />
      )}
      {quote && (
        <Box>
          <h3 className="text-option font-extrabold">{t('craftsman.job.written')}</h3>
          <p className="text-h2">{formatPrice(quote.cents, locale)}</p>
          <p className="text-small whitespace-pre-line text-muted-foreground wrap-anywhere">
            <bdi>{quote.work}</bdi>
          </p>
          {job.status === 'quoted' && (
            <Button type="button" variant="secondary" onClick={onChangePrice} className="mt-3">
              <Pencil aria-hidden />
              {t('craftsman.job.change')}
            </Button>
          )}
        </Box>
      )}
      <Columns>
        {contact && <CustomerBox name={contact.name} zone={job.zone} contact={contact} />}
        <Box>
          <h3 className="text-option font-extrabold">{t('craftsman.job.problem')}</h3>
          <p className="mt-1 mb-3 text-small whitespace-pre-line wrap-anywhere">
            <bdi>{job.description}</bdi>
          </p>
          <ProblemPhotos paths={job.photos} />
        </Box>
      </Columns>
    </>
  )
}

/** A request that is over. Nothing in it says who the customer was. */
function Over({ job }: { job: CraftJob }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { short } = useWhen()
  const ended = endedText(job)
  return (
    <>
      {ended ? (
        <Notice tone="error" icon={ended === 'declined' ? CircleX : Ban} title={t(`craftsman.job.${ended}Title`)}>
          {t(`craftsman.job.${ended}Body`)}
        </Notice>
      ) : (
        job.quote && <PayBox title={t('craftsman.job.collectNow')} hint={t('craftsman.job.collectNowHint')} cents={job.quote.cents} />
      )}
      {job.reports.map((report) => (
        <ReportCard key={report.id} title={t(`craftsman.report.${report.kind === 'not_paid' || report.kind === 'no_show' ? report.kind : 'other'}`)} report={report} />
      ))}
      <Facts
        facts={[
          [t('craftsman.job.zone'), nameIn(locale, job.zone)],
          [t('craftsman.job.when'), short(job, now)],
          [t('craftsman.job.price'), ended === 'declined' && job.quote && formatPrice(job.quote.cents, locale)],
        ]}
      />
      <p className="text-hint text-muted-foreground">{t('craftsman.job.ended')}</p>
    </>
  )
}

function JobPanel({ job, onClose }: { job: CraftJob; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const now = useNow()
  const { short } = useWhen()
  const nameOf = useRequestName()
  const client = useSupabase()
  const { supportPhone, see } = useCraftShift()
  const [asking, setAsking] = useState<'price' | 'finish' | 'cannot' | 'report' | null>(null)
  const { name, look } = jobState(job)
  const isOpen = isServiceOpen(job.status)
  const actions = useQuery({ ...craftActionsQuery(client, job.id), enabled: !isOpen })
  const canReport = !isOpen && actions.data?.canReport === true && !job.reports.some((report) => report.status === 'open')
  const close = () => setAsking(null)

  useEffect(() => see(job.id), [see, job.id])

  const finish = useChange(CRAFTING_KEY, () => completeService(client, job.id), { quiet: true })
  const sendFinish = () =>
    finish.mutate(undefined, {
      onSuccess: close,
      onError(error) {
        const code = error instanceof AppError ? error.code : 'unknown'
        // The page says itself that the request is gone.
        if (code !== 'request_not_found') toast.error(t(`errors.${code}`))
        if (code !== 'network') close()
      },
    })

  const footer =
    job.status === 'accepted' ? (
      <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
        <Button type="button" onClick={() => setAsking('price')} className="lg:flex-1">
          <Banknote aria-hidden />
          {t('craftsman.job.write')}
        </Button>
        <Button type="button" variant="outline" onClick={() => setAsking('cannot')} className="lg:flex-1">
          <Headset aria-hidden />
          {t('craftsman.job.cant')}
        </Button>
      </div>
    ) : job.status === 'approved' ? (
      <Button type="button" block onClick={() => setAsking('finish')}>
        <Check aria-hidden />
        {t('craftsman.job.finish')}
      </Button>
    ) : canReport ? (
      <Button type="button" variant="outline" block onClick={() => setAsking('report')}>
        <MessageSquareWarning aria-hidden />
        {t('craftsman.report.ask')}
      </Button>
    ) : undefined
  return (
    <Detail
      title={nameOf(job)}
      pageSubtitle={short(job, now)}
      badge={<Badge variant={look}>{t(`craftsman.job.state.${name}`)}</Badge>}
      action={isWide && <WhenBadge when={job} now={now} />}
      footer={footer}
      onClose={onClose}
    >
      {isOpen ? <UnderWay job={job} onChangePrice={() => setAsking('price')} /> : <Over job={job} />}
      {asking === 'price' && (job.status === 'accepted' || job.status === 'quoted') && <QuoteSheet job={job} onClose={close} />}
      {/* It closes itself once the answer is there, also if there is nothing left to report by then. */}
      {asking === 'report' && !isOpen && <ReportSheet id={job.id} onClose={close} />}
      <ConfirmSheet
        open={asking === 'finish' && job.status === 'approved'}
        onOpenChange={close}
        title={t('craftsman.job.finishTitle')}
        hint={t('craftsman.job.finishBody', { price: formatPrice(job.quote?.cents ?? 0, locale) })}
        confirmLabel={t('craftsman.job.finishYes')}
        cancelLabel={t('craftsman.job.finishNo')}
        pending={finish.isPending}
        onConfirm={sendFinish}
      />
      <Sheet open={asking === 'cannot' && job.status === 'accepted'} onOpenChange={close} title={t('craftsman.job.cantTitle')} hint={t('craftsman.job.cantBody')}>
        <div className="flex flex-col gap-2 pt-2">
          <SupportButton phone={supportPhone} />
          <Button type="button" variant="ghost" block onClick={close}>
            {t('common.back')}
          </Button>
        </div>
      </Sheet>
    </Detail>
  )
}

/** The request that is open in the list. */
export function CraftJobDetail({ id, onClose }: { id: string; onClose(): void }) {
  const { t } = useTranslation()
  const { userId } = useCraftShift()
  const { data: job, error, isFetching, refetch } = useQuery(craftJobQuery(useSupabase(), id, userId))
  if (job) return <JobPanel job={job} onClose={onClose} />
  return (
    <Detail onClose={onClose}>
      {job === null ? (
        <p className="py-8 text-center text-muted-foreground">{t('craftsman.job.gone')}</p>
      ) : error ? (
        <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
