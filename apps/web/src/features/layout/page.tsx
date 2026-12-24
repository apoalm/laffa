import { cn } from '@laffa/ui/lib/utils'
import type { ComponentProps } from 'react'

/** The design is drawn on a phone, so wider screens keep one phone-sized column. */
export function Page({ className, ...props }: ComponentProps<'main'>) {
  return (
    <main
      className={cn('mx-auto flex min-h-dvh w-full max-w-phone flex-col gap-5 px-5 pt-4 pb-6', className)}
      {...props}
    />
  )
}
