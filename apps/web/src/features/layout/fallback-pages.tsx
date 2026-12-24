import { Button } from '@laffa/ui/components/button'
import { type ErrorComponentProps, Link, useRouter } from '@tanstack/react-router'
import { SearchX, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { StatusPage } from './status-page'

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <StatusPage icon={SearchX} title={t('notFound.title')} description={t('notFound.body')}>
      <Button asChild block>
        <Link to="/">{t('common.home')}</Link>
      </Button>
    </StatusPage>
  )
}

export function ErrorPage({ error, reset }: ErrorComponentProps) {
  // The router does not report what fails on the server. The cause is left out: it may hold personal data.
  if (import.meta.env.SSR) console.error('[page] failed:', error instanceof Error ? error.stack : typeof error)

  const { t } = useTranslation()
  const router = useRouter()

  async function retry() {
    await router.invalidate()
    reset()
  }

  return (
    <StatusPage icon={TriangleAlert} tone="red" title={t('failure.title')} description={t('failure.body')}>
      <Button block onClick={retry}>
        {t('common.retry')}
      </Button>
    </StatusPage>
  )
}
