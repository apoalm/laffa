import { ChevronDown } from 'lucide-react'
import { RadioGroup as Radix } from 'radix-ui'
import { type ComponentProps, type Ref, useId, useState } from 'react'

import { cn } from '../lib/utils'
import { fieldBox, fieldText } from './field-box'
import { RadioGroupItem } from './radio-group'
import { Sheet } from './sheet'

export type SelectOption<T> = {
  value: T
  label: string
  /** At the end of the row, such as a delivery fee. */
  extra?: string
}

type SelectFieldProps<T> = Pick<ComponentProps<'button'>, 'id' | 'aria-describedby' | 'aria-invalid' | 'disabled' | 'onBlur'> & {
  ref?: Ref<HTMLButtonElement>
  // The options decide the type.
  value: NoInfer<T> | null | undefined
  onChange(value: NoInfer<T>): void
  options: readonly SelectOption<T>[]
  placeholder: string
  /** Title of the sheet with the list. */
  title: string
  hint?: string
  closeLabel: string
}

/** Looks like a text field, and opens a sheet with one row for each option. Put it in a Field. */
export function SelectField<T extends string | number>({
  ref,
  value,
  onChange,
  options,
  placeholder,
  title,
  hint,
  closeLabel,
  'aria-describedby': describedBy,
  ...props
}: SelectFieldProps<T>) {
  const [open, setOpen] = useState(false)
  const valueId = useId()
  const chosen = options.find((option) => option.value === value)

  function choose(next: T) {
    onChange(next)
    setOpen(false)
  }

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        // The label names the button in the place of its content, so the value has to be said too.
        aria-describedby={[valueId, describedBy].filter(Boolean).join(' ')}
        onClick={() => setOpen(true)}
        className={cn(
          fieldBox,
          fieldText,
          'flex cursor-pointer items-center gap-2 px-4 text-start focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-navy-100 focus-visible:outline-2 focus-visible:outline-transparent disabled:cursor-default disabled:bg-transparent aria-invalid:border-danger',
        )}
        {...props}
      >
        <span id={valueId} className={cn('min-w-0 flex-1 truncate', !chosen && 'text-placeholder')}>
          <bdi>{chosen?.label ?? placeholder}</bdi>
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0" />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title={title} hint={hint} closeLabel={closeLabel}>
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
      </Sheet>
    </>
  )
}
