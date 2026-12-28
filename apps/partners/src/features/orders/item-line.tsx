import type { OrderItem } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { formatNumber, formatPrice, joinList, kilosText } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** An item of an order, with how much of it and what was chosen. */
export function ItemLine({ item, hidePrice }: { item: OrderItem; hidePrice?: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const quantity =
    item.grams === null ? `${formatNumber(item.pieces ?? 1, locale)} ×` : t('merchant.orders.kilos', { amount: kilosText(item.grams) })
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span className="flex h-8 min-w-13 shrink-0 items-center justify-center rounded-lg bg-navy-50 px-2 text-small font-extrabold">
        {quantity}
      </span>
      <div className="min-w-0 flex-1">
        <p className="leading-8 font-extrabold wrap-anywhere">
          <bdi>{item.name}</bdi>
        </p>
        {item.options.length > 0 && (
          <p className="text-hint text-muted-foreground wrap-anywhere">
            <bdi>{joinList(locale, item.options.map((option) => `${option.group}: ${option.name}`))}</bdi>
          </p>
        )}
        {item.needsPrescription && (
          <Badge variant="rx">
            <FileText aria-hidden />
            {t('merchant.items.prescription')}
          </Badge>
        )}
      </div>
      {!hidePrice && <span className="shrink-0 leading-8 font-semibold">{formatPrice(item.totalCents, locale)}</span>}
    </li>
  )
}
