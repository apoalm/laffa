import { Star } from 'lucide-react'
import { RadioGroup } from 'radix-ui'

type StarsInputProps = {
  label: string
  /** Null until somebody chooses. */
  value: number | null
  onChange(stars: number): void
  /** For stars that are optional: a press on the chosen one takes them back. */
  onClear?(): void
  /** "4 stars" */
  nameOf(stars: number): string
}

/** One to five stars. The arrow keys give more in the direction of reading. */
export function StarsInput({ label, value, onChange, onClear, nameOf }: StarsInputProps) {
  return (
    <RadioGroup.Root
      aria-label={label}
      orientation="horizontal"
      loop={false}
      value={value === null ? '' : String(value)}
      onValueChange={(next) => onChange(Number(next))}
      className="flex justify-center"
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <RadioGroup.Item
          key={star}
          value={String(star)}
          aria-label={nameOf(star)}
          onClick={() => star === value && onClear?.()}
          className="flex size-12 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Star aria-hidden className={star <= (value ?? 0) ? 'size-9 fill-yellow-500 text-yellow-500' : 'size-9 fill-sand-200 text-sand-400'} />
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
