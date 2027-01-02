import { Button } from '@laffa/ui/components/button'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useLoginStore } from '../auth/login-store'
import { recoverBootstrap } from '../lib/bootstrap-client'
import { Page } from './page'
import { StatusPage } from './status-page'

/** Shown instead of a page or a sign-in step that needs the profile, while the profile did not load. */
export function ConnectionProblem() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const router = useRouter()
  const retry = useMutation({
    async mutationFn() {
      await recoverBootstrap(queryClient)
      await router.invalidate()
    },
  })
  const isLoading = useLoginStore((login) => login.loadingAccount)
  if (isLoading) {
    return (
      <Page>
        <div role="status" aria-label={t('common.loading')} className="flex flex-col gap-5">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-12 rounded-full" />
        </div>
      </Page>
    )
  }
  return (
    <StatusPage hasLanguage={false} icon={WifiOff} tone="red" title={t('failure.title')} description={t('errors.network')}>
      <Button block loading={retry.isPending} onClick={() => retry.mutate()}>
        {t('common.retry')}
      </Button>
    </StatusPage>
  )
}
