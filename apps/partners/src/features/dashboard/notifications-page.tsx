import { NotificationList } from '@laffa/web-core/notifications/notification-list'
import { type LinkProps, useCanGoBack, useRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { DashboardPage } from './page'

/** What the bell of a phone leads to. On a laptop its list opens in its place. `home` is for somebody who came with a link. */
export function NotificationsPage({ home }: { home: LinkProps['to'] }) {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  return (
    <DashboardPage title={t('common.notifications')} hasBell={false} onBack={() => (canGoBack ? router.history.back() : void router.navigate({ to: home }))}>
      <div className="shrink-0 overflow-hidden rounded-xl bg-card shadow-sm lg:max-w-3xl">
        <NotificationList />
      </div>
    </DashboardPage>
  )
}
