import { isServiceOpen, type MyServiceSummary } from '@laffa/api'
import { formatPrice, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { Row, useDayOf } from '../orders/order-row'
import { useNow } from '../shell/use-now'
import { hasPassed } from './service-head'
import { useServiceWhen } from './service-text'

const LOOKS = {
  pending: 'open', accepted: 'open', quoted: 'paused', approved: 'open', completed: 'new', rejected_after_quote: 'closed', cancelled: 'closed',
} as const

/** A request for a craftsman among the orders. */
export function ServiceRow({ service }: { service: MyServiceSummary }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const whenOf = useServiceWhen()
  const day = useDayOf(service.createdAt)
  const { status, trade, quoteCents } = service
  const price = quoteCents !== null && formatPrice(quoteCents, locale)
  return (
    <Row
      id={service.id}
      picture={<SectionTile size="sm" color="purple" icon={trade.icon} />}
      name={nameIn(locale, trade)}
      badge={hasPassed(service, now) ? <Badge variant="closed">{t('service.head.passed')}</Badge> : <Badge variant={LOOKS[status]}>{t(`orders.craft.${status}`)}</Badge>}
    >
      <p className="text-small text-muted-foreground">{isServiceOpen(status) ? whenOf(service, now) : day}</p>
      {price && status !== 'rejected_after_quote' && status !== 'cancelled' && (
        <p className="text-small text-muted-foreground">
          {status !== 'completed' && `${t(status === 'quoted' ? 'service.quote.title' : 'service.agreed')}: `}
          <span className="font-extrabold text-foreground">{price}</span>
        </p>
      )}
    </Row>
  )
}
