import { zodResolver } from '@hookform/resolvers/zod'
import type { AuthActions } from '@laffa/api'
import { formatPhone, phoneFormSchema } from '@laffa/shared'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '../../components/field'
import { PhoneInput } from '../../components/phone-input'
import type { CodeSender } from '../send-code'
import { StepForm } from '../step-form'
import { useFieldError } from '../../lib/use-field-error'
import { useIsShown, useTask } from '../use-task'

type PhoneStepProps = {
  phone: string | null
  actions: AuthActions
  codes: CodeSender
  /** Keeps the number, then moves to the step. */
  onDone(phone: string, next: 'password' | 'code'): void
}

export function PhoneStep({ phone: chosenPhone, actions, codes, onDone }: PhoneStepProps) {
  const { t } = useTranslation('shared')
  const fieldError = useFieldError()
  const isShown = useIsShown()
  const { running, error, run } = useTask<'submit'>()
  const form = useForm({
    resolver: zodResolver(phoneFormSchema),
    // The field shows the country code itself.
    defaultValues: { phone: chosenPhone ? formatPhone(chosenPhone).replace(/^\+20 /, '') : '' },
  })
  const { errors } = form.formState

  const submit = form.handleSubmit(({ phone }) =>
    run(
      'submit',
      async () => {
        const status = await actions.checkPhone(phone)
        if (!isShown()) return
        if (status === 'registered') {
          onDone(phone, 'password')
          return 'leaving'
        }
        await codes.ensure(phone, { createUser: true })
        if (!isShown()) return
        onDone(phone, 'code')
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
