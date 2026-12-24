import { cva, type VariantProps } from 'class-variance-authority'
import { LoaderCircle } from 'lucide-react'
import { Slot } from 'radix-ui'
import type { ComponentProps, MouseEvent } from 'react'

import { cn } from '../lib/utils'

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-center text-body leading-6 font-extrabold select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none aria-disabled:cursor-default [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-hover',
        secondary: 'bg-secondary text-secondary-foreground',
        outline: 'border-[1.5px] border-navy-200 bg-card text-foreground',
        ghost: 'bg-transparent text-foreground',
        destructive: 'bg-destructive text-destructive-foreground',
      },
      size: {
        default: 'min-h-12 px-6 py-2',
        icon: 'size-12',
        'icon-sm': 'size-11',
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Ignores presses and shows a spinner, keeping the variant's colors and keyboard focus. */
    loading?: boolean
    asChild?: boolean
  }

export function Button({
  className,
  variant,
  size,
  block,
  loading = false,
  asChild = false,
  disabled,
  onClickCapture,
  onAuxClickCapture,
  children,
  ...props
}: ButtonProps) {
  const Component = asChild ? Slot.Root : 'button'

  // A link has no disabled state, and a loading button must stay focusable: both are
  // marked aria-disabled, and presses (Enter and form submission included) stop here.
  const inert = loading || (asChild && disabled)
  const look = disabled && !loading

  function guard(handler?: (event: MouseEvent<HTMLButtonElement>) => void) {
    return (event: MouseEvent<HTMLButtonElement>) => {
      if (!inert) return handler?.(event)
      event.preventDefault()
      event.stopPropagation()
    }
  }

  return (
    <Component
      className={cn(
        buttonVariants({ variant, size, block }),
        look && 'disabled:border-transparent disabled:bg-sand-300 disabled:text-sand-700',
        look && variant === 'ghost' && 'disabled:bg-transparent disabled:text-sand-600',
        look && asChild && 'aria-disabled:border-transparent aria-disabled:bg-sand-300 aria-disabled:text-sand-700',
        look && asChild && variant === 'ghost' && 'aria-disabled:bg-transparent aria-disabled:text-sand-600',
        className,
      )}
      disabled={asChild ? undefined : disabled}
      {...props}
      aria-busy={loading || undefined}
      aria-disabled={inert || undefined}
      onClickCapture={guard(onClickCapture)}
      onAuxClickCapture={guard(onAuxClickCapture)}
    >
      {loading && <LoaderCircle aria-hidden className="animate-spin" />}
      <Slot.Slottable>{children}</Slot.Slottable>
    </Component>
  )
}
