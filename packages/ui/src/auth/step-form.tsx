import type { AppErrorCode } from '@laffa/shared'
import type { ComponentProps, ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '../components/button'
import { FieldError } from '../components/field-error'
import { cn } from '../lib/utils'

/** LoginFlow moves the focus here when the step changes, so a screen reader says the new title. */
export function StepTitle({ className, ...props }: ComponentProps<'h1'>) {
  return <h1 tabIndex={-1} className={cn('text-h2 outline-hidden', className)} {...props} />
}

type StepFormProps = Pick<ComponentProps<'form'>, 'onSubmit' | 'ref'> & {
  title: string
  body: ReactNode
  submitLabel: string
  submitRef?: Ref<HTMLButtonElement>
  pending: boolean
  disabled?: boolean
  /** An error that belongs to no field. */
  error: AppErrorCode | null
  children: ReactNode
}

/** The screen of one step: a title, fields, and the button at the bottom. */
export function StepForm({
  title,
  body,
  submitLabel,
  submitRef,
  pending,
  disabled,
  error,
  children,
  ...props
}: StepFormProps) {
  const { t } = useTranslation('shared')
  return (
    // With "post", a form sent before React starts does not put a password in the URL.
    <form method="post" noValidate className="flex flex-1 flex-col gap-5" {...props}>
      <div className="flex flex-col gap-1">
        <StepTitle>{title}</StepTitle>
        <p className="text-muted-foreground">{body}</p>
      </div>
      {children}
      <div className="mt-auto flex flex-col gap-3">
        {error && <FieldError id="login-error">{t(`errors.${error}`)}</FieldError>}
        <Button ref={submitRef} type="submit" block loading={pending} disabled={disabled}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

/** Tells the password manager which account the password on this screen belongs to. */
export function AccountField({ phone }: { phone: string | null }) {
  return phone && <input type="text" name="username" autoComplete="username" value={phone} readOnly hidden />
}

/** A link in the text that does something on this page. */
export function LinkButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'cursor-pointer rounded-lg font-extrabold text-foreground underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:cursor-default',
        className,
      )}
      {...props}
    />
  )
}
