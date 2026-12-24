import { zodResolver } from '@hookform/resolvers/zod'
import type { AuthActions } from '@laffa/api'
import { signInFormSchema } from '@laffa/shared'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '../../components/field'
import { PasswordInput } from '../../components/password-input'
import { ensureCode, type LoginSession } from '../send-code'
import { AccountField, LinkButton, StepForm } from '../step-form'
import { PhoneText } from '../text-with'
import { useFieldError } from '../use-field-error'
import { useIsShown, useTask } from '../use-task'

type PasswordStepProps = {
  phone: string
  session: LoginSession
  actions: AuthActions
  onChangePhone(): void
  onCodeSent(session: LoginSession): void
  onSignedIn(): Promise<void>
}

export function PasswordStep({ phone, session, actions, onChangePhone, onCodeSent, onSignedIn }: PasswordStepProps) {
  const { t } = useTranslation('shared')
  const fieldError = useFieldError()
  const isShown = useIsShown()
  const { running, error, run } = useTask<'submit' | 'forgot'>()
  const form = useForm({ resolver: zodResolver(signInFormSchema) })

  const submit = form.handleSubmit(({ password }) =>
    run(
      'submit',
      async () => {
        await actions.signIn({ phone, password })
        await onSignedIn()
      },
      { wrong_password: () => form.setError('password', { message: 'wrong_password' }, { shouldFocus: true }) },
    ),
  )

  const forgot = () =>
    run('forgot', async () => {
      const next = await ensureCode(actions, session, phone, { createUser: false })
      if (!isShown()) return
      onCodeSent(next)
      return 'leaving'
    })

  return (
    <StepForm
      title={t('auth.password.title')}
      body={
        <>
          <PhoneText phone={phone} />
          {' · '}
          <LinkButton onClick={onChangePhone}>{t('auth.password.change')}</LinkButton>
        </>
      }
      submitLabel={t('auth.password.submit')}
      pending={running === 'submit'}
      error={error}
      onSubmit={submit}
    >
      <AccountField phone={phone} />
      <Field label={t('auth.password.label')} error={fieldError(form.formState.errors.password)}>
        <PasswordInput
          autoComplete="current-password"
          showLabel={t('auth.password.show')}
          hideLabel={t('auth.password.hide')}
          {...form.register('password')}
        />
      </Field>
      <LinkButton
        className="min-h-11 self-start"
        aria-busy={running === 'forgot' || undefined}
        aria-disabled={running !== null || undefined}
        onClick={forgot}
      >
        {t('auth.password.forgot')}
      </LinkButton>
    </StepForm>
  )
}
