import { PageHeader } from '@laffa/ui/components/page-header'
import { cn } from '@laffa/ui/lib/utils'
import { Page } from '@laffa/web-core/components/page'
import { NotificationBell } from '@laffa/web-core/notifications/bell'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'

type DashboardPageProps = {
  title: string
  /** Beside the title on a wide screen, and after everything else on a phone. */
  action?: ReactNode
  /** In the header of a phone, for a small button. */
  headerAction?: ReactNode
  /** Back to the page it belongs to, on a phone. */
  onBack?(): void
  /** Leaves out the title and the action, for content that brings its own. */
  bare?: boolean
  /** False for the page that the bell leads to. */
  hasBell?: boolean
  children: ReactNode
}

/**
 * A page of a dashboard, with its title. On a wide screen it scrolls next to the navigation.
 *
 * Both widths render the children at the same place of the same elements. Otherwise React would build them
 * again when a window is resized or a tablet is turned, and what is typed in a form would be gone.
 */
export function DashboardPage({ title, action, headerAction, onBack, bare, hasBell = true, children }: DashboardPageProps) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  return (
    // Relative, like every part here that scrolls: the hidden inputs of Radix would make the whole page longer.
    <Page className={cn('min-h-0 flex-1 gap-3', isWide && 'relative mx-0 h-full min-h-0 max-w-none gap-4 overflow-y-auto p-6')}>
      {bare ? null : isWide ? (
        <div className="flex max-w-6xl items-center justify-between gap-4">
          <h1 className="text-h1">{title}</h1>
          {action}
        </div>
      ) : (
        <PageHeader title={title} onBack={onBack} backLabel={t('common.back')} end={<>{headerAction}{hasBell && <NotificationBell place="below" />}</>} />
      )}
      <Fragment key="content">{children}</Fragment>
      {!bare && !isWide && action}
    </Page>
  )
}
