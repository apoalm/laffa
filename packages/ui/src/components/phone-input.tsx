import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'
import { fieldGroup, fieldText, isAriaInvalid } from './field-box'

type PhoneInputProps = ComponentProps<'input'> & { invalid?: boolean }

/** An Egyptian mobile number. Laid out left to right in both languages. */
export function PhoneInput({ className, invalid, ...props }: PhoneInputProps) {
  const isInvalid = invalid ?? isAriaInvalid(props['aria-invalid'])
  return (
    <div dir="ltr" className={cn(fieldGroup, isInvalid && 'border-danger focus-within:border-danger', className)}>
      <span className="flex items-center border-e-[1.5px] border-input bg-sand-100 px-4 text-body leading-6 font-extrabold">
        +20
      </span>
      <input
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        {...props}
        aria-invalid={isInvalid || undefined}
        className={cn(fieldText, 'outline-hidden min-w-0 flex-1 bg-transparent px-4 font-semibold')}
      />
    </div>
  )
}
