import { Tabs as Radix } from 'radix-ui'
import type { ReactNode } from 'react'

import { cn } from '../lib/utils'

type TabsProps<T extends string> = {
  label: string
  value: T
  onChange(value: T): void
  tabs: readonly { value: T; label: string; /** Something new in it. */ count?: { shown: string; label: string } }[]
  /** They share the whole width. */
  isEven?: boolean
  /** For the content. */
  className?: string
  /** The content of the open tab. */
  children: ReactNode
}

export function Tabs<T extends string>({ label, value, onChange, tabs, isEven, className, children }: TabsProps<T>) {
  return (
    <Radix.Root value={value} onValueChange={(next) => onChange(next as T)} className={cn(isEven && 'flex min-w-0 flex-1 flex-col')}>
      <Radix.List aria-label={label} className={cn('flex overflow-x-auto', isEven ? 'rounded-xl bg-card px-2 shadow-sm' : 'gap-6 border-b')}>
        {tabs.map((tab) => (
          <Radix.Trigger
            key={tab.value}
            value={tab.value}
            className={cn(isEven && 'flex-1', 'h-12 shrink-0 cursor-pointer border-b-3 border-transparent text-body font-semibold text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[state=active]:border-orange-500 data-[state=active]:font-extrabold data-[state=active]:text-foreground')}
          >
            {tab.label}{' '}
            {tab.count && (
              <span className="ms-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-caption text-white">
                <span aria-hidden>{tab.count.shown}</span>
                <span className="sr-only">{tab.count.label}</span>
              </span>
            )}
          </Radix.Trigger>
        ))}
      </Radix.List>
      <Radix.Content value={value} className={cn('outline-hidden', className)}>
        {children}
      </Radix.Content>
    </Radix.Root>
  )
}
