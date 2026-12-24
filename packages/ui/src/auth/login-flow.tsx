import type { AuthActions } from '@laffa/api'
import type { Locale, LoginStep, Surface } from '@laffa/shared'
import { type ReactNode, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { PageHeader } from '../components/page-header'
import { type CodeSender, type CodesSentAt, createCodeSender } from './send-code'
import { closeSession } from './session-turns'
import { CodeStep } from './steps/code-step'
import { NewPasswordStep } from './steps/new-password-step'
import { PasswordStep } from './steps/password-step'
import { PhoneStep } from './steps/phone-step'
import { ProfileStep } from './steps/profile-step'
import { WelcomeStep } from './steps/welcome-step'
import { useTask } from './use-task'

export type LoginSession = {
  /** The number the visitor chose. */
  phone: string | null
  codesSentAt: CodesSentAt
}

export type LoginFlowProps = {
  surface: Surface
  step: LoginStep
  onStepChange(step: LoginStep): void
  /** Keep it in memory only: a phone number must not reach the URL or the storage. */
  session: LoginSession
  onPhoneChange(phone: string): void
  /** Add it to `codesSentAt`. It can come late, when the visitor has chosen another number or left. */
  onCodeSent(phone: string, sentAt: number): void
  /** The user whose profile is loaded. The last steps save to this account and to no other. */
  userId: string | null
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

/** The steps for somebody who is signed in. Leaving the others with a session closes it. */
const STEPS_IN_SESSION: ReadonlySet<LoginStep> = new Set(['profile', 'new-password'])

/** Signing in and signing up by phone, shared by the customer site and the partners site. */
export function LoginFlow({ headerEnd, ...props }: LoginFlowProps) {
  const { step, actions, session, onCodeSent } = props
  const { t } = useTranslation('shared')
  const { running, run } = useTask<'back'>()

  // True from a right code or password until the app has loaded the account.
  const hasSession = useRef(false)

  const root = useRef<HTMLDivElement>(null)
  const shownStep = useRef(step)
  // The step that was already left, until the app shows the next one.
  const leftStep = useRef<LoginStep | null>(null)
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    leftStep.current = null
    root.current?.querySelector('h1')?.focus()
    // Left with the browser's back button, before the account loaded.
    if (hasSession.current && !STEPS_IN_SESSION.has(step)) void closeSession(actions)
    hasSession.current = false
  }, [step, actions])

  function onStepChange(next: LoginStep) {
    if (leftStep.current === step) return
    leftStep.current = step
    props.onStepChange(next)
  }

  const opening = (open: () => Promise<void>) => async () => {
    hasSession.current = true
    await open()
    hasSession.current = false
  }

  const previous = PREVIOUS_STEP[step]
  function goBack(target: LoginStep) {
    if (!STEPS_IN_SESSION.has(step) && !hasSession.current) return onStepChange(target)
    // The session would lead straight back here.
    void run('back', async () => {
      await closeSession(actions)
      hasSession.current = false
      onStepChange(target)
    })
  }

  // Kept here as well, because a screen may ask before React has passed the new time down.
  const codesSentAt = useRef(session.codesSentAt)
  useEffect(() => {
    codesSentAt.current = session.codesSentAt
  }, [session.codesSentAt])
  const codes = createCodeSender(
    actions,
    (phone) => codesSentAt.current[phone],
    (phone, sentAt) => {
      codesSentAt.current = { ...codesSentAt.current, [phone]: sentAt }
      onCodeSent(phone, sentAt)
    },
  )

  return (
    <div ref={root} className="flex flex-1 flex-col gap-5">
      <PageHeader
        backLabel={t('common.back')}
        onBack={previous ? () => goBack(previous) : undefined}
        backPending={running === 'back'}
        end={headerEnd}
      />
      <Step {...props} onStepChange={onStepChange} opening={opening} codes={codes} goBack={goBack} />
    </div>
  )
}

type StepProps = Omit<LoginFlowProps, 'headerEnd'> & {
  opening(open: () => Promise<void>): () => Promise<void>
  codes: CodeSender
  goBack(target: LoginStep): void
}

function Step({ step, session, actions, opening, codes, goBack, ...props }: StepProps) {
  const { surface, locale, userId, onStepChange, onPhoneChange, onVerified, onAuthenticated } = props
  const { phone, codesSentAt } = session

  function choosePhone(chosen: string, next: LoginStep) {
    onPhoneChange(chosen)
    onStepChange(next)
  }

  const phoneStep = <PhoneStep phone={phone} actions={actions} codes={codes} onDone={choosePhone} />
  switch (step) {
    case 'welcome':
      return (
        <WelcomeStep
          surface={surface}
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
          actions={actions}
          codes={codes}
          onChangePhone={() => goBack('phone')}
          onForgot={() => onStepChange('forgot')}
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
          codeSentAt={codesSentAt[phone] ?? null}
          actions={actions}
          codes={codes}
          onVerified={opening(() => onVerified(step === 'code' ? 'profile' : 'new-password'))}
        />
      )
    case 'profile':
      return (
        // What was typed belongs to one user, so another one gets a new form.
        <ProfileStep
          key={userId}
          surface={surface}
          userId={userId}
          phone={phone}
          locale={locale}
          actions={actions}
          onRegistered={onAuthenticated}
        />
      )
    case 'new-password':
      return <NewPasswordStep key={userId} userId={userId} phone={phone} actions={actions} onSaved={onAuthenticated} />
  }
}
