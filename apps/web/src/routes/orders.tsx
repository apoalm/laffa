import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ClipboardList } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ShopShell, TitleBar } from '../features/shell/shop-shell'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/orders')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('orders.title')),
  component: OrdersPage,
})

/** Nobody can order yet, so there is nothing to read. */
function OrdersPage() {
  const { t } = useTranslation()
  const bootstrap = Route.useRouteContext({ select: (context) => context.bootstrap })
  if (isAccountUnknown(bootstrap)) return <ConnectionProblem />
  const isGuest = !bootstrap.profile
  return (
    <ShopShell header={<TitleBar title={t('orders.title')} />} className="flex flex-col justify-center">
      <EmptyState
        icon={ClipboardList}
        title={t(isGuest ? 'orders.guest' : 'orders.empty')}
        description={t(isGuest ? 'orders.guestBody' : 'orders.emptyBody')}
        action={
          isGuest && (
            <Button asChild>
              <Link to="/login" search={{ redirect: '/orders' }}>
                {t('account.guest.signIn')}
              </Link>
            </Button>
          )
        }
      />
    </ShopShell>
  )
}
