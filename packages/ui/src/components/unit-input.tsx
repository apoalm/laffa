import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'
import { fieldGroup, fieldText, isAriaInvalid } from './field-box'

type UnitInputProps = ComponentProps<'input'> & {
  /** What the number counts, such as a currency. */
  unit: string
}

/** A number with its unit at the end. The number is always written left to right. */
export function UnitInput({ unit, className, ...props }: UnitInputProps) {
  return (
    <div
      className={cn(
        fieldGroup,
        'items-center pe-4',
        isAriaInvalid(props['aria-invalid']) && 'border-danger focus-within:border-danger',
        className,
      )}
    >
      <input
        dir="ltr"
        inputMode="decimal"
        autoComplete="off"
        className={cn(fieldText, 'h-full min-w-0 flex-1 bg-transparent ps-4 outline-hidden rtl:text-end')}
        {...props}
      />
      <span aria-hidden className="ps-2 text-small text-muted-foreground">
        {unit}
      </span>
    </div>
  )
}
