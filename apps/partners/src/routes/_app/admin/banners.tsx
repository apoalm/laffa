import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { AdminPage } from '../../../features/admin/shell/admin-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/banners')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.banners')),
  component: Banners,
})

function Banners() {
  const { t } = useTranslation()
  return <AdminPage title={t('admin.nav.banners')}>{null}</AdminPage>
}
