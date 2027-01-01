import { myApplicationQuery } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { Notice } from '@laffa/ui/components/notice'
import { toast } from '@laffa/ui/components/toaster'
import { refreshSession } from '@laffa/web-core/auth/session'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { StatusPage } from '@laffa/web-core/components/status-page'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useTurnOn } from '@laffa/web-core/push/ask-card'
import { PushHelpSheet } from '@laffa/web-core/push/help-sheet'
import { usePush } from '@laffa/web-core/push/use-push'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { Bell, BellRing, Clock } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** For a partner whose application waits for an admin. */
export function ReviewPage() {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const router = useRouter()
  const signOut = useSignOut({ goHome: true })
  const { state, isComputer } = usePush()
  const turnOn = useTurnOn({ hasAccount: false })
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const isBlocked = state === 'blocked'
  const mayAsk = ['off', 'homeScreen', 'asking', 'saving'].includes(state)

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
    <StatusPage
      icon={Clock}
      tone="navy"
      title={t('pending.title')}
      description={t('pending.body')}
      note={
        state === 'on' ? (
          <div className="flex items-center gap-3 rounded-xl bg-teal-50 p-4 text-teal-700">
            <BellRing aria-hidden className="size-5 shrink-0" />
            <p className="text-option font-extrabold">{t(isComputer ? 'pending.willNotifyWide' : 'pending.willNotify')}</p>
          </div>
        ) : (
          isBlocked && <Notice tone="warning">{t('push.state.blocked')}</Notice>
        )
      }
    >
      {mayAsk && (
        <Button block loading={state === 'asking' || state === 'saving'} onClick={() => (state === 'homeScreen' ? setIsHelpOpen(true) : void turnOn())}>
          <Bell aria-hidden />
          {t('pending.notify')}
        </Button>
      )}
      {isBlocked && (
        <Button variant="secondary" block onClick={() => setIsHelpOpen(true)}>
          {t('push.unblock')}
        </Button>
      )}
      <Button variant={mayAsk ? 'secondary' : 'default'} block loading={check.isPending} onClick={() => check.mutate()}>
        {t('review.checkAgain')}
      </Button>
      <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('account.signOut')}
      </Button>
      <PushHelpSheet kind={state === 'homeScreen' ? 'homeScreen' : 'unblock'} open={isHelpOpen} onOpenChange={setIsHelpOpen} hasAccount={false} />
    </StatusPage>
  )
}
