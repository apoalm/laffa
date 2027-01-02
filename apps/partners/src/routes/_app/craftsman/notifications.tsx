import { createFileRoute } from '@tanstack/react-router'

import { NotificationsPage } from '../../../features/dashboard/notifications-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/craftsman/notifications')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('common.notifications')),
  component: () => <NotificationsPage home="/craftsman" />,
})
