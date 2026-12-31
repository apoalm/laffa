import { RadioGroup as Radix } from 'radix-ui'

import { cn } from '../lib/utils'

type ChoiceRowProps<T extends string> = {
  /** Chips stand alone and may scroll sideways. Segments share one track, for two or three short choices. */
  look: 'chips' | 'segmented'
  label: string
  /** Null until somebody chooses. */
  value: T | null
  onChange(value: T): void
  options: readonly { value: T; label: string; /** Under the label of a segment. */ hint?: string }[]
  /** Of the chosen chip. What is about craftsmen is purple. */
  tone?: keyof typeof tones
  disabled?: boolean
  className?: string
}

const tones = {
  navy: 'aria-checked:border-navy-800 aria-checked:bg-navy-800',
  purple: 'aria-checked:border-purple-600 aria-checked:bg-purple-600',
}

const looks = {
  chips: {
    row: 'flex gap-2 overflow-x-auto p-0.5',
    item: 'h-11 border bg-card px-4 aria-checked:text-white',
  },
  segmented: {
    row: 'flex gap-1 rounded-full bg-sand-200 p-1',
    item: 'h-10 flex-1 px-4 text-sand-800 aria-checked:bg-card aria-checked:font-extrabold aria-checked:text-foreground aria-checked:shadow-xs',
  },
}

/** One choice of a few that are all in sight. */
export function ChoiceRow<T extends string>({ look, label, value, onChange, options, tone = 'navy', disabled, className }: ChoiceRowProps<T>) {
  const hasHints = options.some(({ hint }) => hint)
  return (
    <Radix.Root
      aria-label={label}
      orientation="horizontal"
      value={value ?? ''}
      disabled={disabled}
      onValueChange={(next) => onChange(next as T)}
      className={cn(looks[look].row, hasHints && 'rounded-2xl', className)}
    >
      {options.map((option) => (
        <Radix.Item
          key={option.value}
          value={option.value}
          className={cn(
            'shrink-0 cursor-pointer rounded-full text-small font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default',
            looks[look].item,
            look === 'chips' && tones[tone],
            hasHints && 'h-auto min-h-13 rounded-xl px-1 py-1.5',
          )}
        >
          {option.label}
          {option.hint && (
            <>
              {' '}
              <span className="block text-caption font-normal text-muted-foreground">{option.hint}</span>
            </>
          )}
        </Radix.Item>
      ))}
    </Radix.Root>
  )
}
