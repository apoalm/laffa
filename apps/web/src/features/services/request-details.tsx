import type { RequestedTrade } from '@laffa/api'
import { formatPrice, nameIn } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { MapPin } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { PrivatePhoto } from '../../components/private-photo'

/** What was asked for, a line for each part of it. */
export function Lines({ rows }: { rows: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-sand-200">
      {rows.map(({ label, value }) => (
        <div key={label} className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 text-end font-semibold wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export const Written = ({ children }: { children: string }) => (
  <OwnText lines="all" className="justify-end">
    {children}
  </OwnText>
)

export function TradeName({ trade }: { trade: RequestedTrade }) {
  const locale = useLocale()
  return (
    <span className="inline-flex items-center gap-2">
      <SectionTile size="xs" color="purple" icon={trade.icon} />
      {nameIn(locale, trade)}
    </span>
  )
}

type RequestDetailsProps = {
  /** Left out where the title of the page has it. */
  trade?: RequestedTrade
  description: string
  when: string
  photos: readonly string[]
  /** The town and the area, and the way there. */
  place: { name: string; street: string } | null
  /** Once the customer agreed to it. */
  agreedCents?: number | null
  /** How it is paid, while that is still to come. */
  payment?: string
}

/** All that the craftsman gets to know, for the last look before it is sent and for afterwards. */
export function RequestDetails({ trade, description, when, photos, place, agreedCents, payment }: RequestDetailsProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const rows = [
    ...(trade ? [{ label: t('services.summary.trade'), value: <TradeName trade={trade} /> }] : []),
    { label: t('services.summary.problem'), value: <Written>{description}</Written> },
    { label: t('services.summary.when'), value: when },
    ...(agreedCents != null ? [{ label: t('service.agreed'), value: formatPrice(agreedCents, locale) }] : []),
    ...(payment ? [{ label: t('services.summary.payment'), value: payment }] : []),
  ]
  return (
    <section aria-labelledby={titleId}>
      <Card className="flex flex-col gap-3">
        <h2 id={titleId} className="text-title font-extrabold">
          {t('service.details')}
        </h2>
        <Lines rows={rows} />
        {photos.length > 0 && (
          <div className="flex gap-2">
            {photos.map((path, index) => (
              <PrivatePhoto key={path} path={path} label={`${t('services.photos.title')} ${index + 1}`} />
            ))}
          </div>
        )}
        {place && (
          <div className="flex gap-2 border-t border-sand-200 pt-3 text-small">
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-orange-600" />
            <div className="min-w-0">
              <p className="font-extrabold wrap-anywhere">{place.name}</p>
              {place.street && (
                <OwnText lines="all" className="text-muted-foreground">
                  {place.street}
                </OwnText>
              )}
            </div>
          </div>
        )}
      </Card>
    </section>
  )
}
