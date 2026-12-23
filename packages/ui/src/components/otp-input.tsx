import { toLatinDigits } from '@laffa/shared'
import { OTPInput, type SlotProps } from 'input-otp'
import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'

const LENGTH = 6

/** Latin digits only, whatever keyboard or clipboard the code came from. */
const toCode = (text: string) => toLatinDigits(text).replace(/\D/g, '').slice(0, LENGTH)

type OtpInputProps = Pick<
  ComponentProps<'input'>,
  'id' | 'name' | 'autoFocus' | 'aria-describedby' | 'aria-invalid'
> & {
  'aria-label': string
  value: string
  onChange(value: string): void
  onComplete?(value: string): void
  invalid?: boolean
  disabled?: boolean
}

export function OtpInput({ onChange, invalid, ...props }: OtpInputProps) {
  const isInvalid = invalid || props['aria-invalid'] === true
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

function Slot({ char, isActive, invalid, disabled }: SlotProps & { invalid: boolean; disabled?: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'flex h-14 w-12 items-center justify-center rounded-xl border-[1.5px] border-input bg-card text-otp shadow-xs',
        char !== null && 'border-navy-300',
        isActive && 'border-ring ring-3 ring-navy-100',
        invalid && 'border-danger',
        disabled && 'bg-transparent text-sand-500 shadow-none',
      )}
    >
      {char}
    </div>
  )
}
