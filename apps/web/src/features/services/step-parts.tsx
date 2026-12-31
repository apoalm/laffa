import { isAppErrorCode } from '@laffa/shared'
import { FieldError } from '@laffa/ui/components/field-error'
import { cn } from '@laffa/ui/lib/utils'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { ServiceForm } from './use-service-form'
import type { Step } from './use-request'

export type StepProps = {
  form: ServiceForm
  /** Somebody wanted to go on, so the step says what is missing. */
  isAsked: boolean
}

/** How far it came: a line for each step. The title of the page says it in words. */
export function StepBar({ step }: { step: Step }) {
  return (
    <div aria-hidden className="flex gap-1 pb-2 lg:pt-3 lg:pb-0">
      {[1, 2, 3, 4].map((one) => (
        <span key={one} className={cn('h-1 flex-1 rounded-full', one <= step ? 'bg-purple-600' : 'bg-purple-100')} />
      ))}
    </div>
  )
}

/** The content of a step: on the page itself on a phone, and on a card of a wide screen. */
type StepPanelProps = {
  title: string
  titleId?: string
  /** They came from another step. */
  isMoved: boolean
  /** The content has a card of its own, with its own title there. */
  isBare?: boolean
  children: ReactNode
}

export function StepPanel({ title, titleId, isMoved, isBare, children }: StepPanelProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const ownId = useId()
  const id = titleId ?? ownId
  useEffect(() => {
    // A screen reader goes on at the new step, and not at a button that is gone.
    if (isMoved) heading.current?.focus({ preventScroll: true })
    // Once, as it comes.
  }, [])
  return (
    <section aria-labelledby={id} className={cn('flex flex-col gap-3', !isBare && 'lg:rounded-xl lg:bg-card lg:p-4 lg:shadow-sm')}>
      <h2 ref={heading} id={id} tabIndex={-1} className={cn('text-h2 outline-hidden', isBare ? 'lg:sr-only' : 'lg:text-title lg:font-extrabold')}>
        {title}
      </h2>
      {children}
    </section>
  )
}

/** The name of a group of choices, which has its own for a screen reader. */
export const GroupName = ({ children }: { children: ReactNode }) => (
  <span aria-hidden className="text-small font-semibold">
    {children}
  </span>
)

/** What is wrong with a field of the step, as the schemas say it. */
export function StepError({ code }: { code: string | undefined }) {
  const { t } = useTranslation()
  const id = useId()
  if (!code) return null
  return <FieldError id={id}>{t(`errors.${isAppErrorCode(code) ? code : 'unknown'}`)}</FieldError>
}
