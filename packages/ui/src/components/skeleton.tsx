import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'

/** A placeholder shape. Size it with className; say "loading" on the region around it. */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      aria-hidden
      className={cn('animate-skeleton rounded-lg bg-sand-200 motion-reduce:animate-none', className)}
      {...props}
    />
  )
}
