import { ChevronDown } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'

import { cn } from '../lib/utils'

type DisclosureProps = {
  title: string
  badge?: ReactNode
  /** Stays closed on a wide screen too, inside a panel that is long already. */
  isInPanel?: boolean
  children: ReactNode
}

/** A card that opens with a press on a phone. A wide screen has room for it, and shows it all the time. */
export function Disclosure({ title, badge, isInPanel, children }: DisclosureProps) {
  const id = useId()
  const [isOpen, setIsOpen] = useState(false)
  return (
    <section className={cn('rounded-xl bg-card text-card-foreground shadow-sm', isInPanel && 'lg:bg-background lg:shadow-none')}>
      <h2 className="text-option font-extrabold">
        {!isInPanel && (
          <span className="flex items-center gap-2 px-4 pt-4 text-title font-extrabold max-lg:hidden">
            {title}
            {badge}
          </span>
        )}
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            'flex min-h-13 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4 text-start focus-visible:outline-2 focus-visible:outline-ring',
            !isInPanel && 'lg:hidden',
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {title}
            {badge}
          </span>
          <ChevronDown aria-hidden className={cn('size-5 shrink-0 transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')} />
        </button>
      </h2>
      <div id={id} className={cn('px-4 pb-4', !isOpen && (isInPanel ? 'hidden' : 'max-lg:hidden'))}>
        {children}
      </div>
    </section>
  )
}
