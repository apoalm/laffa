import { EmptyState } from '@laffa/ui/components/empty-state'
import { PageHeader } from '@laffa/ui/components/page-header'
import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LanguageButton } from './language-button'
import { Page } from './page'

type StatusPageProps = Pick<ComponentProps<typeof EmptyState>, 'icon' | 'tone' | 'title' | 'description'> & {
  /** Above the buttons. */
  note?: ReactNode
  /** False where somebody may have an account page, which has the language. */
  hasLanguage?: boolean
  /** The buttons at the bottom of the screen. */
  children: ReactNode
}

/** A whole screen that says one thing, such as a suspended account. */
export function StatusPage({ note, hasLanguage = true, children, ...message }: StatusPageProps) {
  const { t } = useTranslation()
  return (
    <Page>
      <PageHeader backLabel={t('common.back')} end={hasLanguage && <LanguageButton />} />
      <div className="flex flex-1 flex-col justify-center">
        <EmptyState size="page" {...message} />
      </div>
      {note}
      <div className="flex flex-col gap-3">{children}</div>
    </Page>
  )
}
