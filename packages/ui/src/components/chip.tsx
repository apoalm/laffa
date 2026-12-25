import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'

/** A filter that is on or off. For one choice of a few, use ChoiceRow. */
export function Chip({ pressed, className, ...props }: ComponentProps<'button'> & { pressed: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={cn(
        'inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border bg-card px-4 text-small font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-navy-800 aria-pressed:bg-navy-800 aria-pressed:text-white [&_svg]:size-4 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    />
  )
}
