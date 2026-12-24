import { Button } from '@laffa/ui/components/button'
import { toast } from '@laffa/ui/components/toaster'
import { refreshSession } from '@laffa/web-core/auth/session'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { StatusPage } from '@laffa/web-core/components/status-page'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { CircleX, Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type ReviewPageProps = { status: 'pending' | 'rejected'; supportPhone: string | null }

/** For an account that an admin has not approved, or has refused. */
export function ReviewPage({ status, supportPhone }: ReviewPageProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const router = useRouter()
  const signOut = useSignOut({ goHome: true })

  const check = useMutation({
    async mutationFn() {
      const page = await refreshSession(queryClient)
      // If the account has changed, the guard moves on to its new page.
      await router.invalidate()
      if (page && page.profile?.status !== status) return
      if (!page || !page.profileKnown) toast.error(t('errors.network'))
      else toast(t(`${status}.unchanged`))
    },
  })

  const isRejected = status === 'rejected'
  return (
    <StatusPage
      icon={isRejected ? CircleX : Clock}
      tone={isRejected ? 'red' : 'navy'}
      title={t(`${status}.title`)}
      description={t(`${status}.body`)}
    >
      {isRejected && <SupportButton phone={supportPhone} />}
      <Button
        variant={isRejected && supportPhone ? 'secondary' : 'default'}
        block
        loading={check.isPending}
        onClick={() => check.mutate()}
      >
        {t('review.checkAgain')}
      </Button>
      <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('account.signOut')}
      </Button>
    </StatusPage>
  )
}
