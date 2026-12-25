import { PageHeader } from '@laffa/ui/components/page-header'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { Page } from '@laffa/web-core/components/page'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '../../../lib/use-is-wide'

type AdminPageProps = {
  title: string
  /** Beside the title on a wide screen, and after everything else on a phone. */
  action?: ReactNode
  /** In the header of a phone, for a small button. */
  headerAction?: ReactNode
  /** Back to the page it belongs to, on a phone. */
  onBack?(): void
  children: ReactNode
}

/** A page of the dashboard, with its title. On a wide screen it scrolls next to the navigation. */
export function AdminPage({ title, action, headerAction, onBack, children }: AdminPageProps) {
  const { t } = useTranslation()
  if (!useIsWide()) {
    return (
      <Page className="min-h-0 gap-3">
        <PageHeader title={title} onBack={onBack} backLabel={t('common.back')} end={<>{headerAction}<LanguageButton /></>} />
        {children}
        {action}
      </Page>
    )
  }
  return (
    // Relative, like every part here that scrolls: the hidden inputs of Radix would make the whole page longer.
    <main className="relative flex h-dvh flex-col gap-4 overflow-y-auto p-6">
      <div className="flex max-w-6xl items-center justify-between gap-4">
        <h1 className="text-h1">{title}</h1>
        {action}
      </div>
      {children}
    </main>
  )
}
