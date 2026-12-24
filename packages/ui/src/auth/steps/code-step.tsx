import type { AuthActions } from '@laffa/api'
import { formatPhone, OTP_EXPIRY_SECONDS, OTP_RESEND_SECONDS } from '@laffa/shared'
import { Clock, MessageCircle } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '../../components/button'
import { Field } from '../../components/field'
import { OtpInput } from '../../components/otp-input'
import type { CodeSender } from '../send-code'
import { openSession } from '../session-turns'
import { StepForm } from '../step-form'
import { PhoneText, TextWith } from '../text-with'
import { useSecondsSince } from '../use-seconds-since'
import { useIsShown, useTask } from '../use-task'

type CodeStepProps = {
  /** "code" creates an account, and "forgot" leads to a new password. */
  step: 'code' | 'forgot'
  phone: string
  codeSentAt: number | null
  actions: AuthActions
  codes: CodeSender
  onVerified(): Promise<void>
}

const CODE_LENGTH = 6

const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function CodeStep({ step, phone, codeSentAt, actions, codes, onVerified }: CodeStepProps) {
  const { t } = useTranslation('shared')
  const isShown = useIsShown()
  const { running, error, run } = useTask<'submit' | 'resend'>()
  const [code, setCode] = useState('')
  const [refused, setRefused] = useState<'code_invalid' | 'code_expired' | null>(null)
  // A code works once. After that, only opening the account can be tried again.
  const [verified, setVerified] = useState(false)

  const age = useSecondsSince(codeSentAt)
  const expired = !verified && (refused === 'code_expired' || age >= OTP_EXPIRY_SECONDS)
  const secondsLeft = OTP_RESEND_SECONDS - age
  const problem = expired ? 'code_expired' : refused

  const form = useRef<HTMLFormElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const submitButton = useRef<HTMLButtonElement>(null)
  const resendButton = useRef<HTMLButtonElement>(null)

  // Locking the boxes drops the focus, so it goes to the button that comes next.
  useEffect(() => {
    if (!expired && !verified) return
    const { activeElement } = document
    const focusIsHere = activeElement === document.body || form.current?.contains(activeElement)
    if (focusIsHere) (verified ? submitButton : resendButton).current?.focus()
  }, [expired, verified])

  // The boxes open again with a new code.
  const shownCode = useRef(codeSentAt)
  useEffect(() => {
    if (shownCode.current === codeSentAt) return
    shownCode.current = codeSentAt
    input.current?.focus()
  }, [codeSentAt])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!verified && (expired || code.length < CODE_LENGTH)) return
    void run(
      'submit',
      async () => {
        if (!verified) {
          const verify = () => actions.verifyCode({ phone, code, sentAt: codeSentAt ?? 0 })
          if (!(await openSession(verify, actions, isShown))) return
          setVerified(true)
        }
        await onVerified()
      },
      {
        code_invalid() {
          setRefused('code_invalid')
          input.current?.focus()
        },
        code_expired: () => setRefused('code_expired'),
      },
    )
  }

  const resend = () =>
    run('resend', async () => {
      await codes.send(phone, { createUser: step === 'code' })
      setCode('')
      setRefused(null)
    })

  const text = { phone: formatPhone(phone), time: minutes(Math.max(0, secondsLeft)) }
  return (
    <StepForm
      ref={form}
      submitRef={submitButton}
      title={t(`auth.${step}.title`)}
      body={
        <TextWith text={t(`auth.${step}.body`, { phone: text.phone })} value={text.phone}>
          <PhoneText phone={phone} />
        </TextWith>
      }
      submitLabel={verified && error ? t('common.retry') : t('auth.code.submit')}
      pending={running === 'submit'}
      disabled={!verified && (expired || code.length < CODE_LENGTH)}
      error={error}
      onSubmit={submit}
    >
      <Field label={t('auth.code.title')} hideLabel error={problem ? t(`errors.${problem}`) : undefined}>
        <OtpInput
          ref={input}
          aria-label={t('auth.code.title')}
          value={code}
          disabled={expired || verified}
          onChange={(next) => {
            setCode(next)
            setRefused(null)
          }}
        />
      </Field>
      {verified ? null : secondsLeft > 0 && !expired ? (
        <p className="flex items-center gap-2 text-small text-muted-foreground">
          <Clock aria-hidden className="size-4 shrink-0" />
          <span>
            <TextWith text={t('auth.code.resendIn', { time: text.time })} value={text.time}>
              <bdi className="font-extrabold">{text.time}</bdi>
            </TextWith>
          </span>
        </p>
      ) : (
        <Button
          ref={resendButton}
          type="button"
          variant="secondary"
          block
          loading={running === 'resend'}
          onClick={resend}
        >
          {running !== 'resend' && <MessageCircle aria-hidden />}
          {t('auth.code.resend')}
        </Button>
      )}
    </StepForm>
  )
}
