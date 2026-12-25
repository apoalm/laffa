import { Check } from 'lucide-react'
import { Checkbox as Radix } from 'radix-ui'
import { type ReactNode, useId } from 'react'

import { cn } from '../lib/utils'
import { Badge } from './badge'
import { FieldError } from './field-error'

export type CheckboxOption = { value: string; label: string; extra?: ReactNode; disabled?: boolean }

type CheckboxListProps = {
  title: string
  hint: string
  badge?: string
  /** Replaces the hint and frames the group in red. */
  error?: string
  value: readonly string[]
  onChange(value: string[]): void
  options: readonly CheckboxOption[]
  /** When that many are chosen, the others wait until one is given up. The only one of a list changes places. */
  max: number
  /** Replaces the hint then. */
  limitHint: string
}

/** Several choices out of a list, such as extras. The look of RadioGroup. */
export function CheckboxList({ title, hint, badge, error, value, onChange, options, max, limitHint }: CheckboxListProps) {
  const id = useId()
  const isFull = max > 1 && value.length >= max

  function toggle(option: string, isChosen: boolean) {
    if (!isChosen) return onChange(value.filter((one) => one !== option))
    onChange(max === 1 ? [option] : [...value, option])
  }

  return (
    <div
      role="group"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-hint`}
      className={cn('rounded-xl border-2 border-transparent bg-card px-4 pt-4 shadow-xs', error && 'border-danger')}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div id={`${id}-title`} className="text-body font-extrabold">
            {title}
          </div>
          {error ? (
            <FieldError id={`${id}-hint`}>{error}</FieldError>
          ) : (
            <p id={`${id}-hint`} aria-live="polite" className={cn('text-hint text-muted-foreground', isFull && 'font-semibold text-orange-700')}>
              {isFull ? limitHint : hint}
            </p>
          )}
        </div>
        {badge && <Badge variant={error ? 'soldout' : 'rx'}>{badge}</Badge>}
      </div>
      <div className="divide-y divide-sand-200">
        {options.map((option) => {
          const isChosen = value.includes(option.value)
          return (
            <label
              key={option.value}
              className="flex min-h-13 cursor-pointer items-center gap-3 text-option has-disabled:cursor-default has-data-[state=checked]:font-extrabold has-disabled:text-sand-600"
            >
              <Radix.Root
                checked={isChosen}
                disabled={option.disabled || (isFull && !isChosen)}
                onCheckedChange={(next) => toggle(option.value, next === true)}
                className="flex size-5.5 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-sand-500 bg-card text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:border-sand-300 disabled:bg-sand-100 data-[state=checked]:border-navy-800 data-[state=checked]:bg-navy-800"
              >
                <Radix.Indicator>
                  <Check aria-hidden className="size-4" strokeWidth={3} />
                </Radix.Indicator>
              </Radix.Root>
              <span className="flex-1">
                <bdi>{option.label}</bdi>
              </span>
              {option.extra && <span className="font-normal text-muted-foreground">{option.extra}</span>}
            </label>
          )
        })}
      </div>
    </div>
  )
}
