import { Eye, EyeOff } from 'lucide-react'
import { type ComponentProps, useState } from 'react'

import { cn } from '../lib/utils'
import { fieldGroup, fieldText, isAriaInvalid } from './field-box'

type PasswordInputProps = Omit<ComponentProps<'input'>, 'type'> & {
  invalid?: boolean
  /** Names of the eye button, from the caller's translations. */
  showLabel: string
  hideLabel: string
}

export function PasswordInput({ className, invalid, showLabel, hideLabel, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const isInvalid = invalid ?? isAriaInvalid(props['aria-invalid'])
  const Icon = visible ? EyeOff : Eye
  return (
    <div dir="ltr" className={cn(fieldGroup, isInvalid && 'border-danger focus-within:border-danger', className)}>
      <input
        autoCapitalize="none"
        spellCheck={false}
        {...props}
        type={visible ? 'text' : 'password'}
        aria-invalid={isInvalid || undefined}
        className={cn(fieldText, 'outline-hidden min-w-0 flex-1 bg-transparent ps-4')}
      />
      <button
        type="button"
        aria-label={visible ? hideLabel : showLabel}
        disabled={props.disabled}
        onClick={() => setVisible(!visible)}
        className="flex w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:text-sand-500"
      >
        <Icon aria-hidden className="size-5" />
      </button>
    </div>
  )
}
