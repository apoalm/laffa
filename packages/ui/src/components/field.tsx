import { Label } from 'radix-ui'
import { cloneElement, type ComponentProps, type ReactElement, type ReactNode, useId } from 'react'

import { cn } from '../lib/utils'
import { Badge } from './badge'
import { FieldError } from './field-error'

type ControlProps = Pick<ComponentProps<'input'>, 'id' | 'aria-describedby' | 'aria-invalid'>

type FieldProps = {
  label: string
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean
  hint?: string
  /** Replaces the hint and marks the input invalid. */
  error?: string
  labelIcon?: ReactNode
  optionalLabel?: string
  /** One input component. Field gives it its id and ARIA attributes. */
  children: ReactElement<ControlProps>
}

export function Field({ label, hideLabel, hint, error, labelIcon, optionalLabel, children }: FieldProps) {
  const generatedId = useId()
  const id = children.props.id ?? generatedId
  const messageId = `${id}-message`
  const describedBy = [children.props['aria-describedby'], (error || hint) && messageId]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="flex flex-col gap-2">
      <div className={cn('flex items-center gap-2', hideLabel && 'sr-only')}>
        <Label.Root htmlFor={id} className="flex items-center gap-2 text-small font-semibold [&_svg]:size-4">
          {labelIcon && <span aria-hidden>{labelIcon}</span>}
          {label}
        </Label.Root>
        {optionalLabel && <Badge variant="closed">{optionalLabel}</Badge>}
      </div>
      {cloneElement(children, {
        id,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': error ? true : children.props['aria-invalid'],
      })}
      {error ? (
        <FieldError id={messageId}>{error}</FieldError>
      ) : (
        hint && (
          <p id={messageId} className="text-hint text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
