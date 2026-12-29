import { type MyPrescription, signedMediaQuery } from '@laffa/api'
import { formatClock, formatNumber, formatPrice, prescriptionSteps } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { Timeline } from '@laffa/ui/components/timeline'
import { ZoomPhoto } from '@laffa/ui/components/zoom-photo'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { usePrescriptionStep } from './step-look'

function Photo({ path, label }: { path: string; label: string }) {
  const { t } = useTranslation()
  const link = useQuery(signedMediaQuery(useSupabase(), path))
  if (!link.data) return <Skeleton className="size-16 rounded-lg" />
  return (
    <div className="size-16 shrink-0">
      <ZoomPhoto
        label={label}
        src={link.data}
        openLabel={t('upload.open', { name: label })}
        closeLabel={t('common.close')}
        // The link lives for a few minutes, and the page may be open for longer.
        onError={() => link.isStale && void link.refetch()}
        className="h-16"
      />
    </div>
  )
}

/** What the customer sent. */
export function SentCard({ prescription: { photos, note } }: { prescription: MyPrescription }) {
  const { t } = useTranslation()
  const titleId = useId()
  return (
    <section aria-labelledby={titleId}>
      <Card className="flex flex-wrap items-center gap-3">
        <div className="flex gap-2">
          {photos.map((path, index) => (
            <Photo key={path} path={path} label={photos.length === 1 ? t('cart.rx.photo') : `${t('cart.rx.photo')} ${index + 1}`} />
          ))}
        </div>
        <div className="min-w-40 flex-1">
          <h2 id={titleId} className="text-option font-extrabold">
            {t('rx.follow.yours')}
          </h2>
          {note && <p className="text-small text-muted-foreground wrap-anywhere">{t('rx.follow.yourNote', { note: `\u2068${note}\u2069` })}</p>}
        </div>
      </Card>
    </section>
  )
}

/** What the pharmacy wrote: its prices are final. */
export function QuotedItems({ prescription: { items, pharmacistNote } }: { prescription: MyPrescription }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  return (
    <section aria-labelledby={titleId}>
      <Card>
        <h2 id={titleId} className="text-title font-extrabold">
          {t('cart.items')}
        </h2>
        <ul className="divide-y divide-sand-200">
          {items.map((item) => (
            <li key={item.id} className="flex gap-3 py-3 text-small">
              <span className="min-w-6 shrink-0 font-extrabold text-orange-600">{item.unitCents === null ? '–' : `${formatNumber(item.pieces, locale)}×`}</span>
              {item.unitCents === null ? (
                <s className="min-w-0 flex-1 text-muted-foreground wrap-anywhere">{t('rx.follow.notAvailable', { name: `\u2068${item.name}\u2069` })}</s>
              ) : (
                <>
                  <span className="min-w-0 flex-1 font-extrabold wrap-anywhere">
                    <bdi>{item.name}</bdi>
                  </span>
                  <span className="shrink-0 font-extrabold">{formatPrice(item.pieces * item.unitCents, locale)}</span>
                </>
              )}
            </li>
          ))}
        </ul>
        {pharmacistNote && (
          <p className="rounded-xl bg-background px-3.5 py-2.5 text-small wrap-anywhere">
            <span className="text-muted-foreground">{t('rx.follow.pharmacistNote')}</span> <bdi>{pharmacistNote}</bdi>
          </p>
        )}
      </Card>
    </section>
  )
}

export function PrescriptionTimeline({ prescription }: { prescription: MyPrescription }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const lookOf = usePrescriptionStep()
  return (
    <Card>
      <Timeline
        label={t('order.title')}
        steps={prescriptionSteps(prescription.status, prescription).map(({ step, state, at }) => ({
          key: step, ...lookOf(step, state), detail: at && formatClock(at, locale), state,
        }))}
      />
    </Card>
  )
}
