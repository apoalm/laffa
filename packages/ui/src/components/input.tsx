import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'
import { fieldBox, fieldText } from './field-box'

export function Input({ className, dir = 'auto', ...props }: ComponentProps<'input'>) {
  return (
    <input
      dir={dir}
      className={cn(
        fieldBox,
        fieldText,
        'px-4 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-navy-100 focus-visible:outline-2 focus-visible:outline-transparent disabled:bg-transparent aria-invalid:border-danger',
        className,
      )}
      {...props}
    />
  )
}
