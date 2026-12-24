import { Button } from '@laffa/ui/components/button'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { WifiOff } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { bootstrapQuery, recoverBootstrap } from '../lib/bootstrap-client'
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

  // The page may learn by itself that this is a guest. Other pages do not change then, but this one must.
  const { data: isKnown } = useQuery({ ...bootstrapQuery, enabled: false, select: (page) => !page.incomplete })
  useEffect(() => {
    if (isKnown) void router.invalidate()
  }, [isKnown, router])

  return (
    <StatusPage icon={WifiOff} tone="red" title={t('failure.title')} description={t('errors.network')}>
      <Button block loading={retry.isPending} onClick={() => retry.mutate()}>
        {t('common.retry')}
      </Button>
    </StatusPage>
  )
}
