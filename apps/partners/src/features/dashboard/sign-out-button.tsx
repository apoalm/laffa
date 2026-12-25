import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { type ComponentProps, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { hasUnsaved } from './use-unsaved'

/** Signs out. It asks first if a form has something unsaved: afterwards nobody could save it any more. */
export function SignOutButton({ variant }: Pick<ComponentProps<typeof Button>, 'variant'>) {
  const { t } = useTranslation()
  const signOut = useSignOut({ goHome: true })
  const [isAsking, setIsAsking] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant={variant}
        block
        loading={signOut.isPending}
        onClick={() => (hasUnsaved() ? setIsAsking(true) : signOut.mutate())}
      >
        {t('account.signOut')}
      </Button>
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t('dashboard.unsavedTitle')}
        hint={t('dashboard.unsavedBody')}
        confirmLabel={t('dashboard.leave')}
        cancelLabel={t('dashboard.stay')}
        danger
        onConfirm={() => {
          setIsAsking(false)
          signOut.mutate()
        }}
      />
    </>
  )
}
