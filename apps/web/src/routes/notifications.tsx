import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { NotificationList } from '@laffa/web-core/notifications/notification-list'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { customerRedirect } from '../features/account/account-access'
import { ShopShell, TitleBar } from '../features/shell/shop-shell'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/notifications')({
  ssr: 'data-only',
  beforeLoad: ({ context, location }) => {
    const target = customerRedirect(context.bootstrap, location.href)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('common.notifications')),
  component: MyNotifications,
})

/** What the bell of a phone leads to. On a laptop its list opens in its place. */
function MyNotifications() {
  const { t } = useTranslation()
  const hasProfile = Route.useRouteContext({ select: (context) => context.bootstrap.profile !== null })
  if (!hasProfile) return <ConnectionProblem />
  return (
    <ShopShell header={<TitleBar hasBack title={t('common.notifications')} />} hasNav={false} hasCart={false}>
      <div className="overflow-hidden rounded-xl bg-card shadow-sm lg:max-w-3xl">
        <NotificationList />
      </div>
    </ShopShell>
  )
}
