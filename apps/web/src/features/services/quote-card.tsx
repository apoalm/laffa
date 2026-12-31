import type { MyService } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Card } from '@laffa/ui/components/card'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Banknote } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

/** What it costs and what for, in the words of the craftsman. The customer agrees to both. */
export function QuoteCard({ quote }: { quote: NonNullable<MyService['quote']> }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="flex flex-col items-center gap-1 rounded-xl border-2 border-purple-200 bg-card p-4 text-center">
      <h2 id={titleId} className="text-hint font-semibold text-purple-700">
        {t('service.quote.title')}
      </h2>
      <p aria-live="polite" className="text-display">
        {formatPrice(quote.cents, locale)}
      </p>
      {quote.beforeCents !== null && (
        <Badge variant="urgent" className="h-auto min-h-6 py-0.5 whitespace-normal">
          {t('service.quote.was', { price: formatPrice(quote.beforeCents, locale) })}
        </Badge>
      )}
      <p className="max-w-full text-small text-muted-foreground">
        {t('service.quote.wrote')}{' '}
        <bdi className="whitespace-pre-line text-foreground wrap-anywhere">{quote.work}</bdi>
      </p>
    </section>
  )
}

/** Both have agreed, and it does not change any more. */
export function AgreedPrice({ cents }: { cents: number }) {
  const { t } = useTranslation()
  return (
    <Card className="flex items-center justify-between gap-3">
      <p className="text-muted-foreground">{t('service.agreed')}</p>
      <p className="font-extrabold">{formatPrice(cents, useLocale())}</p>
    </Card>
  )
}

export function PayCash({ cents }: { cents: number }) {
  const { t } = useTranslation()
  return (
    <p className="flex items-center gap-3 rounded-xl bg-navy-800 p-4 text-option font-extrabold text-white">
      <Banknote aria-hidden className="size-5 shrink-0 text-yellow-300" />
      {t('service.pay', { price: formatPrice(cents, useLocale()) })}
    </p>
  )
}
