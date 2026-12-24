import type { AuthActions } from '@laffa/api'
import type { Locale, LoginStep, Surface } from '@laffa/shared'
import { type ReactNode, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { PageHeader } from '../components/page-header'
import type { LoginSession } from './send-code'
import { CodeStep } from './steps/code-step'
import { NewPasswordStep } from './steps/new-password-step'
import { PasswordStep } from './steps/password-step'
import { PhoneStep } from './steps/phone-step'
import { ProfileStep } from './steps/profile-step'
import { WelcomeStep } from './steps/welcome-step'
import { useTask } from './use-task'

export type { LoginSession }

export type LoginFlowProps = {
  surface: Surface
  step: LoginStep
  onStepChange(step: LoginStep): void
  session: LoginSession
  /** Keep it in memory only: a phone number must not reach the URL or the storage. */
  onSessionChange(next: LoginSession): void
  actions: AuthActions
  /** Saved with a new account. */
  locale: Locale
  logoSrc: string
  /** Shown at the end of the header, such as the language button. */
  headerEnd?: ReactNode
  /** Without it there is no guest button. */
  onBrowseAsGuest?: () => void
  /** A code was right, so there is a session. The app loads the profile, then moves to the step. */
  onVerified(next: 'profile' | 'new-password'): Promise<void>
  /** The account is ready. The app loads the profile and leaves. If this rejects, it can be tried again. */
  onAuthenticated(): Promise<void>
}

const PREVIOUS_STEP: Record<LoginStep, LoginStep | null> = {
  welcome: null,
  phone: 'welcome',
  password: 'phone',
  code: 'phone',
  forgot: 'password',
  profile: 'phone',
  'new-password': 'phone',
}

/** Signing in and signing up by phone, shared by the customer site and the partners site. */
export function LoginFlow({ headerEnd, ...props }: LoginFlowProps) {
  const { step, actions } = props
  const { t } = useTranslation('shared')
  const { running, run } = useTask<'back'>()

  const root = useRef<HTMLDivElement>(null)
  const shownStep = useRef(step)
  // The step that was already left, until the app shows the next one.
  const leftStep = useRef<LoginStep | null>(null)
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    leftStep.current = null
    root.current?.querySelector('h1')?.focus()
  }, [step])

  function onStepChange(next: LoginStep) {
    if (leftStep.current === step) return
    leftStep.current = step
    props.onStepChange(next)
  }

  // True from a right code or password until the app has loaded the account.
  const hasSession = useRef(false)
  const opening = (open: () => Promise<void>) => async () => {
    hasSession.current = true
    await open()
    hasSession.current = false
  }

  const previous = PREVIOUS_STEP[step]
  function goBack(target: LoginStep) {
    if (step !== 'profile' && step !== 'new-password' && !hasSession.current) return onStepChange(target)
    // The session would lead straight back here.
    void run('back', async () => {
      try {
        await actions.signOut()
      } catch {
        // The device is signed out even so.
      }
      hasSession.current = false
      onStepChange(target)
    })
  }

  return (
    <div ref={root} className="flex flex-1 flex-col gap-5">
      <PageHeader
        backLabel={t('common.back')}
        onBack={previous ? () => goBack(previous) : undefined}
        backPending={running === 'back'}
        end={headerEnd}
      />
      <Step {...props} onStepChange={onStepChange} opening={opening} />
    </div>
  )
}

type StepProps = Omit<LoginFlowProps, 'headerEnd'> & {
  opening(open: () => Promise<void>): () => Promise<void>
}

function Step({ step, session, actions, opening, ...props }: StepProps) {
  const { surface, locale, onStepChange, onSessionChange, onVerified, onAuthenticated } = props
  const { phone } = session

  function keepAndGo(next: LoginSession, nextStep: LoginStep) {
    onSessionChange(next)
    onStepChange(nextStep)
  }

  const phoneStep = <PhoneStep session={session} actions={actions} onDone={keepAndGo} />
  switch (step) {
    case 'welcome':
      return (
        <WelcomeStep
          logoSrc={props.logoSrc}
          onSignIn={() => onStepChange('phone')}
          onBrowseAsGuest={props.onBrowseAsGuest}
        />
      )
    case 'phone':
      return phoneStep
    case 'password':
      if (!phone) return phoneStep
      return (
        <PasswordStep
          phone={phone}
          session={session}
          actions={actions}
          onChangePhone={() => onStepChange('phone')}
          onCodeSent={(next) => keepAndGo(next, 'forgot')}
          onSignedIn={opening(onAuthenticated)}
        />
      )
    case 'code':
    case 'forgot':
      if (!phone) return phoneStep
      return (
        <CodeStep
          key={step}
          step={step}
          phone={phone}
          codeSentAt={session.codeSentAt}
          actions={actions}
          onCodeSent={onSessionChange}
          onVerified={opening(() => onVerified(step === 'code' ? 'profile' : 'new-password'))}
        />
      )
    case 'profile':
      return (
        <ProfileStep
          surface={surface}
          phone={phone}
          locale={locale}
          actions={actions}
          onRegistered={onAuthenticated}
        />
      )
    case 'new-password':
      return <NewPasswordStep phone={phone} actions={actions} onSaved={onAuthenticated} />
  }
}
