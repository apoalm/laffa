import { toLatinDigits } from '@laffa/shared'
import { OTPInput, type SlotProps } from 'input-otp'
import type { ComponentProps, Ref } from 'react'

import { cn } from '../lib/utils'
import { isAriaInvalid } from './field-box'

const LENGTH = 6

/** Latin digits only, whatever keyboard or clipboard the code came from. */
const toCode = (text: string) => toLatinDigits(text).replace(/\D/g, '').slice(0, LENGTH)

type OtpInputProps = Pick<
  ComponentProps<'input'>,
  'id' | 'name' | 'autoFocus' | 'onBlur' | 'aria-describedby' | 'aria-invalid'
> & {
  'aria-label': string
  value: string
  onChange(value: string): void
  onComplete?(value: string): void
  invalid?: boolean
  disabled?: boolean
  ref?: Ref<HTMLInputElement>
}

export function OtpInput({ onChange, invalid, ...props }: OtpInputProps) {
  const isInvalid = invalid ?? isAriaInvalid(props['aria-invalid'])
  return (
    <div dir="ltr">
      <OTPInput
        {...props}
        aria-invalid={isInvalid || undefined}
        maxLength={LENGTH}
        inputMode="numeric"
        autoComplete="one-time-code"
        pasteTransformer={toCode}
        onChange={(next) => onChange(toCode(next))}
        containerClassName="flex w-full justify-between gap-2"
        render={({ slots }) =>
          slots.map((slot, index) => (
            <Slot key={index} {...slot} invalid={isInvalid} disabled={props.disabled} />
          ))
        }
      />
    </div>
  )
}

// A disabled code (expired) is grey, never red: the message under it says why.
function Slot({ char, isActive, invalid, disabled }: SlotProps & { invalid: boolean; disabled?: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'flex h-14 w-12 items-center justify-center rounded-xl border-[1.5px] border-input bg-card text-otp shadow-xs',
        char !== null && 'border-navy-300',
        isActive && 'border-ring ring-3 ring-navy-100 outline-2 outline-transparent',
        invalid && !disabled && 'border-danger',
        disabled && 'bg-transparent text-sand-500 shadow-none',
      )}
    >
      {char}
    </div>
  )
}
