import type { ServiceComplaint } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useRequestName } from '../../craftsman/jobs/job-state'
import { Facts } from '../../dashboard/detail'
import { AddressLines } from '../../orders/address-lines'
import { Box } from '../../orders/box'
import { Columns } from '../../orders/columns'
import { PersonBox } from '../../orders/person-box'
import { CustomerLink } from '../customers/customer-link'
import { OrderBadge } from '../orders/order-badge'

/** Both sides of a job. Whoever wrote the complaint comes first. */
export function JobPeople({ complaint: { request, role } }: { complaint: ServiceComplaint }) {
  const { t } = useTranslation()
  const { customer, craftsman, contact, zone } = request
  const who = [
    <PersonBox key="customer" role={t('admin.orders.customer')} name={customer.name} call={customer.phone ? { phone: customer.phone, label: t('driver.orders.callCustomer', { name: customer.name }) } : null}>
      {contact && <AddressLines zone={zone} address={contact} />}
      {customer.cancelledBefore > 0 && (
        <Badge variant="soldout" className="mt-1">
          {t('admin.craft.cancelledBefore', { count: customer.cancelledBefore })}
        </Badge>
      )}
      <p>
        <CustomerLink id={customer.id} />
      </p>
    </PersonBox>,
    craftsman && (
      <PersonBox key="craftsman" role={t('admin.craft.craftsman')} name={craftsman.name} call={craftsman.phone ? { phone: craftsman.phone, label: t('admin.orders.callFor', { name: craftsman.name }) } : null}>
        {role === 'craftsman' ? (
          <p className="text-small text-muted-foreground">{t('admin.complaints.reporter')}</p>
        ) : (
          craftsman.complaintsBefore > 0 && <p className="text-small text-muted-foreground">{t('admin.complaints.before', { count: craftsman.complaintsBefore })}</p>
        )}
      </PersonBox>
    ),
  ]
  return <Columns>{role === 'craftsman' ? who.toReversed() : who}</Columns>
}

/** What they agreed on, in cash and outside Laffa. */
export function JobBox({ complaint }: { complaint: ServiceComplaint }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const nameOf = useRequestName()
  const { id, status, quote } = complaint.request
  return (
    <Box>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-2">
        <h3 className="font-extrabold">{nameOf(complaint)}</h3>
        <OrderBadge work={{ kind: 'service', status }} />
        <Link
          to="/admin/orders/$orderId"
          params={{ orderId: id }}
          search={{ tab: 'done' }}
          className="ms-auto rounded-lg text-small font-semibold text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t('admin.complaints.openRequest')}
        </Link>
      </div>
      {quote && (
        <Facts
          isInBox
          facts={[
            [t(status === 'completed' ? 'admin.craft.agreed' : 'craftsman.job.price'), formatPrice(quote.cents, locale)],
            [t('admin.craft.work'), <bdi key="work" className="whitespace-pre-line">{quote.work}</bdi>],
          ]}
        />
      )}
    </Box>
  )
}
