import { Minus, Plus, Trash2 } from 'lucide-react'

import { cn } from '../lib/utils'

type StepperProps = {
  value: number
  onChange(value: number): void
  /** The value as people read it, such as "¼ kg". */
  text: string
  /** One press. The smallest amount too. */
  step?: number
  max: number
  // Each names the item, because a page has many of these.
  lessLabel: string
  moreLabel: string
  /** With it, the last step down removes the item. Without it, the button stops there. */
  removeLabel?: string
  /** A bin at the last step says what will happen. A card keeps the minus. */
  hasBin?: boolean
  /** The small one is for a line of the cart. */
  size?: 'default' | 'sm'
  className?: string
}

const sizes = {
  default: { button: 'size-11', text: 'min-w-8 text-body' },
  sm: { button: 'size-9', text: 'min-w-7 text-body' },
}

export function Stepper({
  value,
  onChange,
  text,
  step = 1,
  max,
  lessLabel,
  moreLabel,
  removeLabel,
  hasBin = true,
  size = 'default',
  className,
}: StepperProps) {
  const look = sizes[size]
  const button = cn(
    'flex shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:bg-sand-200 disabled:text-sand-600 [&_svg]:size-5',
    look.button,
  )
  const isLast = value <= step
  return (
    <span className={cn('inline-flex shrink-0 items-center rounded-full border bg-card', className)}>
      <button
        type="button"
        aria-label={isLast && removeLabel ? removeLabel : lessLabel}
        disabled={isLast && !removeLabel}
        onClick={() => onChange(Math.max(value - step, 0))}
        className={cn(button, 'bg-navy-50 text-navy-800')}
      >
        {isLast && removeLabel && hasBin ? <Trash2 aria-hidden /> : <Minus aria-hidden />}
      </button>
      <span role="status" className={cn('px-1.5 text-center font-extrabold whitespace-nowrap', look.text)}>
        {text}
      </span>
      <button
        type="button"
        aria-label={moreLabel}
        disabled={value >= max}
        onClick={() => onChange(Math.min(value + step, max))}
        className={cn(button, 'bg-primary text-white')}
      >
        <Plus aria-hidden />
      </button>
    </span>
  )
}
