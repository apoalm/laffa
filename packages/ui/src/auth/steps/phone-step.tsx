import { zodResolver } from '@hookform/resolvers/zod'
import type { AuthActions } from '@laffa/api'
import { formatPhone, phoneFormSchema } from '@laffa/shared'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '../../components/field'
import { PhoneInput } from '../../components/phone-input'
import { ensureCode, type LoginSession } from '../send-code'
import { StepForm } from '../step-form'
import { useFieldError } from '../use-field-error'
import { useIsShown, useTask } from '../use-task'

type PhoneStepProps = {
  session: LoginSession
  actions: AuthActions
  /** Keeps the session, then moves to the step. */
  onDone(session: LoginSession, next: 'password' | 'code'): void
}

export function PhoneStep({ session, actions, onDone }: PhoneStepProps) {
  const { t } = useTranslation('shared')
  const fieldError = useFieldError()
  const isShown = useIsShown()
  const { running, error, run } = useTask<'submit'>()
  const form = useForm({
    resolver: zodResolver(phoneFormSchema),
    // The field shows the country code itself.
    defaultValues: { phone: session.phone ? formatPhone(session.phone).replace(/^\+20 /, '') : '' },
  })
  const { errors } = form.formState

  const submit = form.handleSubmit(({ phone }) =>
    run(
      'submit',
      async () => {
        const status = await actions.checkPhone(phone)
        if (!isShown()) return
        if (status === 'registered') {
          onDone(session.phone === phone ? session : { phone, codeSentAt: null }, 'password')
          return 'leaving'
        }
        const next = await ensureCode(actions, session, phone, { createUser: true })
        if (!isShown()) return
        onDone(next, 'code')
        return 'leaving'
      },
      { invalid_phone: () => form.setError('phone', { message: 'invalid_phone' }, { shouldFocus: true }) },
    ),
  )

  return (
    <StepForm
      title={t('auth.phone.title')}
      body={t('auth.phone.body')}
      submitLabel={t('auth.phone.submit')}
      pending={running !== null}
      disabled={Boolean(errors.phone)}
      error={error}
      onSubmit={submit}
    >
      <Field label={t('auth.phone.label')} error={fieldError(errors.phone)}>
        <PhoneInput {...form.register('phone')} />
      </Field>
    </StepForm>
  )
}
