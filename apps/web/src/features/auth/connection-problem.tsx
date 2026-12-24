import { Button } from '@laffa/ui/components/button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { recoverBootstrap } from '../../lib/bootstrap-client'
import { StatusPage } from '../layout/status-page'

/** Shown instead of a step that needs the profile while the profile did not load. */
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
  return (
    <StatusPage icon={WifiOff} tone="red" title={t('failure.title')} description={t('errors.network')}>
      <Button block loading={retry.isPending} onClick={() => retry.mutate()}>
        {t('common.retry')}
      </Button>
    </StatusPage>
  )
}
