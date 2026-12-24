import { Button } from '@laffa/ui/components/button'
import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSignOut } from '../auth/use-sign-out'
import { StatusPage } from './status-page'
import { SupportButton } from './support-button'

export function SuspendedPage({ supportPhone }: { supportPhone: string | null }) {
  const { t } = useTranslation()
  const signOut = useSignOut({ goHome: true })
  return (
    <StatusPage
      icon={Lock}
      tone="red"
      title={t('account.suspended.title')}
      description={t('account.suspended.body')}
    >
      <SupportButton phone={supportPhone} />
      <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('account.suspended.back')}
      </Button>
    </StatusPage>
  )
}
