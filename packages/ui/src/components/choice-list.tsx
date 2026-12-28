import { RadioGroup as Radix } from 'radix-ui'
import type { ReactNode } from 'react'

import { RadioGroupItem } from './radio-group'

type ChoiceListProps<T extends string | number> = {
  /** Its name, or the id of the title that names it. */
  label?: string
  labelledBy?: string
  // The options decide the type.
  value: NoInfer<T> | null
  onChange(value: NoInfer<T>): void
  options: readonly { value: T; label: string; /** Under the label. */ hint?: string; /** Before the label. */ icon?: ReactNode; /** At the end of the row. */ extra?: ReactNode }[]
  rowClassName?: string
}

/** One choice of a few whole sentences, a row for each. */
export function ChoiceList<T extends string | number>({ label, labelledBy, value, onChange, options, rowClassName }: ChoiceListProps<T>) {
  return (
    <Radix.Root
      aria-label={label}
      aria-labelledby={labelledBy}
      value={value === null ? '' : String(value)}
      onValueChange={(next) => {
        const option = options.find((one) => String(one.value) === next)
        if (option) onChange(option.value)
      }}
      className="divide-y divide-sand-200"
    >
      {options.map((option) => (
        // The name leaves out what stands at the end.
        <RadioGroupItem key={option.value} value={String(option.value)} aria-label={option.label} hint={option.hint} icon={option.icon} extra={option.extra} className={rowClassName}>
          {option.label}
        </RadioGroupItem>
      ))}
    </Radix.Root>
  )
}
