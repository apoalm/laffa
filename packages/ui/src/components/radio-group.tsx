import { RadioGroup as Radix } from 'radix-ui'
import { type ComponentProps, type ReactNode, useId } from 'react'

import { cn } from '../lib/utils'
import { Badge } from './badge'
import { FieldError } from './field-error'

type RadioGroupProps = Omit<ComponentProps<typeof Radix.Root>, 'title'> & {
  title: string
  hint?: string
  /** Text of the badge beside the title, such as "Required". */
  badge?: string
  /** Replaces the hint and frames the group in red. */
  error?: string
}

export function RadioGroup({ title, hint, badge, error, className, children, ...props }: RadioGroupProps) {
  const id = useId()
  const titleId = `${id}-title`
  const messageId = `${id}-message`
  return (
    <div
      className={cn(
        'rounded-xl border-2 border-transparent bg-card px-4 pt-4 shadow-xs',
        error && 'border-danger',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div id={titleId} className="text-body font-extrabold">
            {title}
          </div>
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
        {badge && <Badge variant={error ? 'soldout' : 'rx'}>{badge}</Badge>}
      </div>
      <Radix.Root
        aria-labelledby={titleId}
        aria-describedby={error || hint ? messageId : undefined}
        aria-invalid={error ? true : undefined}
        className="divide-y divide-sand-200"
        {...props}
      >
        {children}
      </Radix.Root>
    </div>
  )
}

type RadioGroupItemProps = Omit<ComponentProps<typeof Radix.Item>, 'children'> & {
  children: ReactNode
  /** Under the name. */
  hint?: string
  /** Between the circle and the name. */
  icon?: ReactNode
  /** Shown at the end of the row, such as an extra price. */
  extra?: ReactNode
}

type RadioCircleProps = Omit<ComponentProps<typeof Radix.Item>, 'children' | 'className'> & { tone?: 'navy' | 'purple' }

export function RadioCircle({ tone = 'navy', ...props }: RadioCircleProps) {
  return (
    <Radix.Item
      className={cn(
        'flex size-5.5 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-sand-500 bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:border-sand-300 disabled:bg-sand-100',
        tone === 'navy' ? 'data-[state=checked]:border-navy-800' : 'data-[state=checked]:border-purple-600',
      )}
      {...props}
    >
      <Radix.Indicator className={cn('size-2.5 rounded-full', tone === 'navy' ? 'bg-navy-800' : 'bg-purple-600')} />
    </Radix.Item>
  )
}

/** A whole row is the target: the label wraps the circle and the name. */
export function RadioGroupItem({ children, hint, icon, extra, className, ...props }: RadioGroupItemProps) {
  const hintId = useId()
  return (
    <label
      className={cn(
        'flex min-h-13 cursor-pointer items-center gap-3 text-option has-disabled:cursor-default has-disabled:text-sand-600',
        className,
      )}
    >
      <RadioCircle aria-describedby={hint ? hintId : undefined} {...props} />
      {icon}
      {/* The wrapper follows the page direction; bdi isolates the name itself. */}
      <span className="min-w-0 flex-1 wrap-anywhere">
        <bdi className={cn(hint && 'font-extrabold')}>{children}</bdi>
        {hint && (
          <span id={hintId} className="block text-hint font-normal text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
      {extra && <span className="font-normal text-muted-foreground">{extra}</span>}
    </label>
  )
}
