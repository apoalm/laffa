import { cva, type VariantProps } from 'class-variance-authority'
import { Clock } from 'lucide-react'
import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'

const badgeVariants = cva(
  'inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-caption whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        open: 'bg-teal-50 text-teal-700',
        closed: 'bg-sand-200 text-sand-800',
        paused: 'bg-yellow-50 text-yellow-800',
        new: 'bg-purple-50 text-purple-700',
        soldout: 'bg-red-50 text-red-700',
        rx: 'bg-navy-50 text-navy-700',
        solid: 'bg-navy-800 text-white',
        soon: 'bg-yellow-100 text-yellow-900',
        urgent: 'bg-yellow-100 text-yellow-900',
      },
    },
  },
)

type BadgeProps = ComponentProps<'span'> & {
  variant: NonNullable<VariantProps<typeof badgeVariants>['variant']>
}

export function Badge({ className, variant, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {variant === 'soon' && <Clock aria-hidden />}
      {children}
    </span>
  )
}
