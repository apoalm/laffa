import { ChevronDown } from 'lucide-react'
import { type ComponentProps, type Ref, useId, useState } from 'react'

import { cn } from '../lib/utils'
import { fieldBox, fieldText } from './field-box'
import { OptionSheet, type SelectOption } from './option-sheet'

export type { SelectOption }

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
      <OptionSheet
        open={open}
        onOpenChange={setOpen}
        value={value}
        onChange={onChange}
        options={options}
        title={title}
        hint={hint}
        closeLabel={closeLabel}
      />
    </>
  )
}
