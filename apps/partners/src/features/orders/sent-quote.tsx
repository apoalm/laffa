import type { PrescriptionItem } from '@laffa/api'
import { formatNumber, formatPrice } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { Box } from './box'

/** What the customer got from the pharmacy. */
export function SentQuote({ request: { items, pharmacistNote } }: { request: { items: readonly PrescriptionItem[]; pharmacistNote: string | null } }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <Box>
      <h3 className="text-option font-extrabold">{t('merchant.rx.quote')}</h3>
      <ul className="divide-y divide-sand-200">
        {items.map((item) => (
          <li key={item.id} className="flex gap-3 py-2.5">
            <span className="min-w-8 shrink-0 font-extrabold">{item.unitCents === null ? '–' : `${formatNumber(item.pieces, locale)} ×`}</span>
            {item.unitCents === null ? (
              <span className="min-w-0 flex-1 text-muted-foreground wrap-anywhere">
                <s>
                  {t('merchant.rx.notAvailable')}: <bdi>{item.name}</bdi>
                </s>
              </span>
            ) : (
              <>
                <span className="min-w-0 flex-1 font-extrabold wrap-anywhere">
                  <bdi>{item.name}</bdi>
                </span>
                <span className="shrink-0 font-semibold">{formatPrice(item.pieces * item.unitCents, locale)}</span>
              </>
            )}
          </li>
        ))}
      </ul>
      {pharmacistNote && (
        <p className="border-t border-sand-200 pt-2.5 text-small wrap-anywhere">
          <span className="text-muted-foreground">{t('merchant.rx.customerNote')}:</span> <bdi>{pharmacistNote}</bdi>
        </p>
      )}
    </Box>
  )
}
