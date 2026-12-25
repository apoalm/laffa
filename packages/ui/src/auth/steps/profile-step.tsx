import { zodResolver } from '@hookform/resolvers/zod'
import type { AuthActions } from '@laffa/api'
import { type Locale, registrationFormSchema, type Surface } from '@laffa/shared'
import { Gift } from 'lucide-react'
import { useMemo } from 'react'
import { useController, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Field } from '../../components/field'
import { Input } from '../../components/input'
import { PasswordInput } from '../../components/password-input'
import { RadioGroup, RadioGroupItem } from '../../components/radio-group'
import { callsInSession } from '../session-turns'
import { AccountField, StepForm } from '../step-form'
import { useFieldError } from '../../lib/use-field-error'
import { useIsShown, useTask } from '../use-task'

type ProfileStepProps = {
  surface: Surface
  userId: string | null
  phone: string | null
  locale: Locale
  actions: AuthActions
  onRegistered(): Promise<void>
}

const PARTNER_ROLES = ['merchant', 'driver', 'craftsman'] as const

export function ProfileStep({ surface, userId, phone, locale, actions, onRegistered }: ProfileStepProps) {
  const { t } = useTranslation('shared')
  const fieldError = useFieldError()
  const isShown = useIsShown()
  const { running, error, run } = useTask<'submit'>()
  const schema = useMemo(() => registrationFormSchema(surface), [surface])
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { role: surface === 'customer' ? 'customer' : undefined },
  })
  const { errors } = form.formState
  // Before the other fields, because the first wrong field gets the focus in this order.
  const { field: role } = useController({ name: 'role', control: form.control })

  const refuse = (field: 'role' | 'fullName' | 'password' | 'inviteCode', message: string) => () =>
    form.setError(field, { message }, { shouldFocus: true })

  // Every request here can be sent again, so a retry starts from the beginning.
  const submit = form.handleSubmit(({ password, ...account }) =>
    run(
      'submit',
      async () => {
        const signedIn = await callsInSession(
          isShown,
          () => actions.setPassword({ userId, password }),
          () => actions.completeRegistration({ ...account, userId, locale }),
        )
        if (signedIn) await onRegistered()
      },
      {
        role_not_allowed: refuse('role', 'role_not_allowed'),
        name_invalid: refuse('fullName', 'name_invalid'),
        weak_password: refuse('password', 'weak_password'),
        invite_code_not_found: refuse('inviteCode', 'invite_code_not_found'),
      },
    ),
  )

  return (
    <StepForm
      title={t('auth.profile.title')}
      body={t('auth.profile.body')}
      submitLabel={t('auth.profile.submit')}
      pending={running !== null}
      error={error}
      onSubmit={submit}
    >
      <AccountField phone={phone} />
      {surface === 'partners' && (
        <RadioGroup
          ref={role.ref}
          name={role.name}
          value={role.value ?? ''}
          onValueChange={role.onChange}
          title={t('auth.profile.role.title')}
          badge={t('common.required')}
          error={fieldError(errors.role)}
        >
          {PARTNER_ROLES.map((name) => (
            <RadioGroupItem key={name} value={name}>
              {t(`auth.profile.role.${name}`)}
            </RadioGroupItem>
          ))}
        </RadioGroup>
      )}
      <Field label={t('auth.profile.name')} error={fieldError(errors.fullName)}>
        <Input autoComplete="name" {...form.register('fullName')} />
      </Field>
      <Field
        label={t('auth.password.label')}
        hint={t('auth.profile.passwordHint')}
        error={fieldError(errors.password)}
      >
        <PasswordInput
          autoComplete="new-password"
          showLabel={t('auth.password.show')}
          hideLabel={t('auth.password.hide')}
          {...form.register('password')}
        />
      </Field>
      {surface === 'customer' && (
        <Field
          label={t('auth.profile.invite')}
          labelIcon={<Gift />}
          optionalLabel={t('common.optional')}
          hint={t('auth.profile.inviteHint')}
          error={fieldError(errors.inviteCode)}
        >
          <Input
            dir="ltr"
            placeholder="SARA25"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            {...form.register('inviteCode')}
          />
        </Field>
      )}
    </StepForm>
  )
}
