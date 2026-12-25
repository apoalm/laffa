import { PageHeader } from '@laffa/ui/components/page-header'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { Page } from '@laffa/web-core/components/page'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '../../../lib/use-is-wide'

/**
 * A page of the dashboard, with its title. On a wide screen it scrolls next to the navigation, and the
 * action stands beside the title. On a phone it comes last.
 */
export function AdminPage({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation()
  if (!useIsWide()) {
    return (
      <Page className="min-h-0 gap-3">
        <PageHeader title={title} backLabel={t('common.back')} end={<LanguageButton />} />
        {children}
        {action}
      </Page>
    )
  }
  return (
    <main className="flex h-dvh flex-col gap-4 overflow-y-auto p-6">
      <div className="flex max-w-6xl items-center justify-between gap-4">
        <h1 className="text-h1">{title}</h1>
        {action}
      </div>
      {children}
    </main>
  )
}
