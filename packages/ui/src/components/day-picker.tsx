import { Checkbox as Radix } from 'radix-ui'

type DayPickerProps = {
  label: string
  /** The days in the order in which people list them. */
  days: readonly { value: number; short: string; name: string }[]
  value: readonly number[]
  onChange(value: number[]): void
  'aria-describedby'?: string
}

/** The days of the week as chips, of which several can be taken. */
export function DayPicker({ label, days, value, onChange, ...props }: DayPickerProps) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2" {...props}>
      {days.map((day) => {
        const isChosen = value.includes(day.value)
        return (
          <Radix.Root
            key={day.value}
            checked={isChosen}
            aria-label={day.name}
            onCheckedChange={() => onChange(isChosen ? value.filter((one) => one !== day.value) : [...value, day.value])}
            className="h-11 min-w-11 cursor-pointer rounded-full border bg-card px-3 text-small font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-checked:border-navy-800 aria-checked:bg-navy-800 aria-checked:text-white"
          >
            {day.short}
          </Radix.Root>
        )
      })}
    </div>
  )
}
