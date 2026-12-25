import { ChevronDown } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'

import { cn } from '../lib/utils'

/** A card that opens with a press on a phone. A wide screen has room for it, and shows it all the time. */
export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  const [isOpen, setIsOpen] = useState(false)
  return (
    <section className="rounded-xl bg-card text-card-foreground shadow-sm">
      <h2 className="text-option font-extrabold">
        <span className="block px-4 pt-4 text-title font-extrabold max-lg:hidden">{title}</span>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => setIsOpen(!isOpen)}
          className="flex min-h-13 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4 text-start focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
        >
          {title}
          <ChevronDown aria-hidden className={cn('size-5 shrink-0 transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')} />
        </button>
      </h2>
      <div id={id} className={cn('px-4 pb-4', !isOpen && 'max-lg:hidden')}>
        {children}
      </div>
    </section>
  )
}
