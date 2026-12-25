import { useTranslation } from 'react-i18next'

import { DashboardPage } from '../../dashboard/page'

export function OrdersPage() {
  const { t } = useTranslation()
  return <DashboardPage title={t('merchant.nav.orders')}>{null}</DashboardPage>
}
