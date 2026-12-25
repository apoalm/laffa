import { RadioGroup as Radix } from 'radix-ui'
import type { ReactNode } from 'react'

import { RadioGroupItem } from './radio-group'
import { Sheet } from './sheet'

export type SelectOption<T> = {
  value: T
  label: string
  /** At the end of the row, such as a delivery fee. */
  extra?: string
}

type OptionSheetProps<T> = {
  open: boolean
  onOpenChange(open: boolean): void
  // The options decide the type.
  value: NoInfer<T> | null | undefined
  onChange(value: NoInfer<T>): void
  options: readonly SelectOption<T>[]
  title: string
  hint?: string
  closeLabel: string
  /** Under the list. */
  children?: ReactNode
}

/** One choice out of a list. A press takes it and closes the sheet. */
export function OptionSheet<T extends string | number>({
  open,
  onOpenChange,
  value,
  onChange,
  options,
  title,
  hint,
  closeLabel,
  children,
}: OptionSheetProps<T>) {
  const chosen = options.find((option) => option.value === value)

  function choose(next: T) {
    onChange(next)
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} hint={hint} closeLabel={closeLabel}>
      <Radix.Root
        aria-label={title}
        className="divide-y divide-sand-200"
        value={chosen ? String(chosen.value) : ''}
        // Arrow keys move the choice, and the sheet stays open for the next one.
        onValueChange={(next) => {
          const option = options.find((candidate) => String(candidate.value) === next)
          if (option) onChange(option.value)
        }}
      >
        {options.map((option) => (
          <div
            key={option.value}
            // A press on the row takes it, also when it was chosen already. Arrow keys make a click without a detail.
            onClick={(event) => {
              if (event.detail > 0) choose(option.value)
            }}
            onKeyDown={(event) => {
              if (event.key !== ' ' && event.key !== 'Enter') return
              event.preventDefault()
              choose(option.value)
            }}
          >
            <RadioGroupItem value={String(option.value)} extra={option.extra}>
              {option.label}
            </RadioGroupItem>
          </div>
        ))}
      </Radix.Root>
      {children}
    </Sheet>
  )
}
