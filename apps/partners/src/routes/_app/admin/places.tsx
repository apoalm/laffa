import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { AdminPage } from '../../../features/admin/shell/admin-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/places')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.places')),
  component: Places,
})

function Places() {
  const { t } = useTranslation()
  return <AdminPage title={t('admin.nav.places')}>{null}</AdminPage>
}
