import { getAccessDecision, type SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { type ComponentProps, useEffect } from 'react'

import { useSignOut } from '../auth/use-sign-out'
import { useSite } from '../site'
import { StatusPage } from './status-page'

type WrongAppPageProps = Pick<ComponentProps<typeof StatusPage>, 'icon' | 'title' | 'description'> & {
  profile: SessionProfile | null
  /** The site this account is for. */
  link: { href: string; label: string }
  /** The button that leads home on this site. */
  homeLabel: string
}

/** For an account that belongs to the other site. */
export function WrongAppPage({ profile, link, homeLabel, ...message }: WrongAppPageProps) {
  const signOut = useSignOut({ goHome: true })
  const isWrongApp = getAccessDecision(useSite().surface, profile) === 'wrong_app'
  const { mutate: leaveAccount } = useSignOut()

  // The account is of no use here, and without a session the visitor can sign in with another number.
  useEffect(() => {
    if (isWrongApp) leaveAccount()
  }, [isWrongApp, leaveAccount])

  return (
    <StatusPage tone="navy" {...message}>
      <Button asChild block>
        <a href={link.href}>{link.label}</a>
      </Button>
      <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
        {homeLabel}
      </Button>
    </StatusPage>
  )
}
