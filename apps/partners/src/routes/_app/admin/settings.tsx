import { createFileRoute } from '@tanstack/react-router'

import { SettingsPage } from '../../../features/admin/settings/settings-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/settings')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.settings')),
  component: SettingsPage,
})
