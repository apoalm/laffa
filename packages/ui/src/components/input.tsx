import type { ComponentProps } from 'react'

import { cn } from '../lib/utils'
import { fieldBox, fieldText } from './field-box'

/**
 * With dir="auto" the text decides the direction, and an empty field would count as left to right. Until
 * something is typed it follows the page instead. The blank placeholder is how CSS sees that it is empty.
 */
export function Input({ className, dir = 'auto', placeholder = ' ', ...props }: ComponentProps<'input'>) {
  return (
    <input
      dir={dir}
      placeholder={placeholder}
      className={cn(
        fieldBox,
        fieldText,
        'px-4 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-navy-100 focus-visible:outline-2 focus-visible:outline-transparent disabled:bg-transparent aria-invalid:border-danger',
        dir === 'auto' && 'rtl:placeholder-shown:[direction:rtl]',
        className,
      )}
      {...props}
    />
  )
}
