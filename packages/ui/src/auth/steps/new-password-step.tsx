import { zodResolver } from '@hookform/resolvers/zod'
import type { AuthActions } from '@laffa/api'
import { newPasswordFormSchema } from '@laffa/shared'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '../../components/field'
import { PasswordInput } from '../../components/password-input'
import { callsInSession } from '../session-turns'
import { AccountField, StepForm } from '../step-form'
import { useFieldError } from '../../lib/use-field-error'
import { useIsShown, useTask } from '../use-task'

type NewPasswordStepProps = {
  userId: string | null
  phone: string | null
  actions: AuthActions
  onSaved(): Promise<void>
}

export function NewPasswordStep({ userId, phone, actions, onSaved }: NewPasswordStepProps) {
  const { t } = useTranslation('shared')
  const fieldError = useFieldError()
  const isShown = useIsShown()
  const { running, error, run } = useTask<'submit'>()
  const form = useForm({ resolver: zodResolver(newPasswordFormSchema) })

  const submit = form.handleSubmit(({ password }) =>
    run(
      'submit',
      async () => {
        if (await callsInSession(isShown, () => actions.setPassword({ userId, password }))) await onSaved()
      },
      { weak_password: () => form.setError('password', { message: 'weak_password' }, { shouldFocus: true }) },
    ),
  )

  return (
    <StepForm
      title={t('auth.newPassword.title')}
      body={t('auth.newPassword.body')}
      submitLabel={t('auth.newPassword.submit')}
      pending={running !== null}
      error={error}
      onSubmit={submit}
    >
      <AccountField phone={phone} />
      <Field
        label={t('auth.newPassword.label')}
        hint={t('auth.profile.passwordHint')}
        error={fieldError(form.formState.errors.password)}
      >
        <PasswordInput
          autoComplete="new-password"
          showLabel={t('auth.password.show')}
          hideLabel={t('auth.password.hide')}
          {...form.register('password')}
        />
      </Field>
    </StepForm>
  )
}
