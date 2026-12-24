import { myApplicationQuery } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { toast } from '@laffa/ui/components/toaster'
import { refreshSession } from '@laffa/web-core/auth/session'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { StatusPage } from '@laffa/web-core/components/status-page'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** For a partner whose application waits for an admin. */
export function ReviewPage() {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const router = useRouter()
  const signOut = useSignOut({ goHome: true })

  const check = useMutation({
    async mutationFn() {
      const page = await refreshSession(queryClient)
      if (page?.profile && page.profile.status !== 'pending') {
        // The answer is there, and a rejection comes with its reason.
        await queryClient.invalidateQueries({ queryKey: myApplicationQuery(client, page.profile.id).queryKey })
      }
      // If the account has changed, the guard moves on to its new page.
      await router.invalidate()
      if (page && page.profile?.status !== 'pending') return
      if (!page || !page.profileKnown) toast.error(t('errors.network'))
      else toast(t('pending.unchanged'))
    },
  })

  return (
    <StatusPage icon={Clock} tone="navy" title={t('pending.title')} description={t('pending.body')}>
      <Button block loading={check.isPending} onClick={() => check.mutate()}>
        {t('review.checkAgain')}
      </Button>
      <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('account.signOut')}
      </Button>
    </StatusPage>
  )
}
