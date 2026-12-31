import { nameIn } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { ShieldCheck } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useAddressText } from '../address/address-text'
import { Lines, RequestDetails, TradeName, Written } from './request-details'
import { StepPanel } from './step-parts'
import type { ServiceForm } from './use-service-form'

/** What is known so far, in the words of the last step. */
function useSoFar({ center, checkout: { address }, text, now }: ServiceForm) {
  const locale = useLocale()
  const { short } = useWhen()
  const { zoneOf, streetOf } = useAddressText()
  const { timing, day, period } = text
  return {
    place: address ? { name: [nameIn(locale, center), zoneOf(address)].filter(Boolean).join(' · '), street: streetOf(address) } : null,
    when: timing === 'now' ? short({ timing, on: null, period: null }, now) : timing && day && period ? short({ timing, on: day, period }, now) : null,
  }
}

/** Beside the first steps on a wide screen: it fills up with each of them. */
export function RequestSummary({ form }: { form: ServiceForm }) {
  const { t } = useTranslation()
  const titleId = useId()
  const { place, when } = useSoFar(form)
  const { trade, text, photos } = form
  const description = text.description.trim()
  const notYet = <span className="font-normal text-muted-foreground">{t('services.summary.notYet')}</span>
  return (
    <section aria-labelledby={titleId} className="max-lg:hidden">
      <Card className="flex flex-col gap-3">
        <h2 id={titleId} className="text-title font-extrabold">
          {t('services.summary.title')}
        </h2>
        <Lines
          rows={[
            { label: t('services.summary.trade'), value: trade ? <TradeName trade={trade} /> : notYet },
            { label: t('services.summary.problem'), value: description ? <Written>{description}</Written> : notYet },
            { label: t('services.photos.title'), value: photos.paths.length > 0 ? t('services.summary.photos', { count: photos.paths.length }) : notYet },
            { label: t('order.address'), value: place?.name ?? notYet },
            { label: t('services.summary.when'), value: when ?? notYet },
            { label: t('services.summary.payment'), value: t('services.summary.cash') },
          ]}
        />
      </Card>
    </section>
  )
}

/** The last look before it is sent. */
export function ReviewStep({ form, isMoved }: { form: ServiceForm; isMoved: boolean }) {
  const { t } = useTranslation()
  const { place, when } = useSoFar(form)
  return (
    <StepPanel title={t('services.review.title')} isMoved={isMoved} isBare>
      <RequestDetails
        trade={form.trade ?? undefined}
        description={form.text.description.trim()}
        when={when ?? ''}
        photos={form.photos.paths}
        place={place}
        payment={t('services.summary.cash')}
      />
    </StepPanel>
  )
}

export function FreeVisit() {
  const { t } = useTranslation()
  return (
    <p className="flex gap-3 rounded-xl bg-purple-50 p-4 font-semibold text-purple-900">
      <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-purple-600" />
      {t('services.freeVisit')}
    </p>
  )
}
