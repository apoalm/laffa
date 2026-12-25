import { RadioGroup as Radix } from 'radix-ui'
import { type ReactNode, useId } from 'react'

import { cn } from '../lib/utils'
import { RadioCircle } from './radio-group'

type ChoiceCard<T extends string> = { value: T; label: string; children?: ReactNode; /** Beside the circle. */ icon?: ReactNode; disabled?: boolean }

type ChoiceCardsProps<T extends string> = {
  /** The id of the title that names them. */
  labelledBy: string
  value: T | null
  onChange?(value: T): void
  options: readonly ChoiceCard<T>[]
}

function CardRow<T extends string>({ value, label, children, icon, disabled }: ChoiceCard<T>) {
  const id = useId()
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-3 rounded-xl border-[1.5px] border-input p-3 has-aria-checked:border-navy-800',
        disabled && 'cursor-default bg-sand-100',
      )}
    >
      <RadioCircle value={value} disabled={disabled} aria-label={label} aria-describedby={children ? id : undefined} />
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-option font-extrabold wrap-anywhere">
          <bdi>{label}</bdi>
        </span>
        {children && (
          <span id={id} className="block">
            {children}
          </span>
        )}
      </span>
    </label>
  )
}

/** One choice of a few that need more than a line, such as addresses. */
export function ChoiceCards<T extends string>({ labelledBy, value, onChange, options }: ChoiceCardsProps<T>) {
  return (
    <Radix.Root aria-labelledby={labelledBy} value={value ?? ''} onValueChange={(next) => onChange?.(next as T)} className="flex flex-col gap-2">
      {options.map((option) => (
        <CardRow key={option.value} {...option} />
      ))}
    </Radix.Root>
  )
}
