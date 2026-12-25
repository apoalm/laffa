import { RadioGroup as Radix } from 'radix-ui'

import { RadioGroupItem } from './radio-group'

type ChoiceListProps<T extends string> = {
  label: string
  value: T
  onChange(value: T): void
  options: readonly { value: T; label: string }[]
}

/** One choice of a few whole sentences, a row for each. */
export function ChoiceList<T extends string>({ label, value, onChange, options }: ChoiceListProps<T>) {
  return (
    <Radix.Root aria-label={label} value={value} onValueChange={(next) => onChange(next as T)} className="divide-y divide-sand-200">
      {options.map((option) => (
        <RadioGroupItem key={option.value} value={option.value}>
          {option.label}
        </RadioGroupItem>
      ))}
    </Radix.Root>
  )
}
