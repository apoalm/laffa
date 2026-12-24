import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'
import { fieldBox, fieldText } from './field-box'

export function Textarea({ className, dir = 'auto', placeholder = ' ', ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      dir={dir}
      placeholder={placeholder}
      className={cn(
        fieldBox,
        fieldText,
        'h-auto min-h-24 px-4 py-3 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-navy-100 focus-visible:outline-2 focus-visible:outline-transparent aria-invalid:border-danger',
        dir === 'auto' && 'rtl:placeholder-shown:[direction:rtl]',
        className,
      )}
      {...props}
    />
  )
}
