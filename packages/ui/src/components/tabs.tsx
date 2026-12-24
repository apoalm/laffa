import { Tabs as Radix } from 'radix-ui'
import type { ReactNode } from 'react'

type TabsProps<T extends string> = {
  label: string
  value: T
  onChange(value: T): void
  tabs: readonly { value: T; label: string }[]
  /** The content of the open tab. */
  children: ReactNode
}

export function Tabs<T extends string>({ label, value, onChange, tabs, children }: TabsProps<T>) {
  return (
    <Radix.Root value={value} onValueChange={(next) => onChange(next as T)}>
      <Radix.List aria-label={label} className="flex gap-6 overflow-x-auto border-b">
        {tabs.map((tab) => (
          <Radix.Trigger
            key={tab.value}
            value={tab.value}
            className="h-12 shrink-0 cursor-pointer border-b-3 border-transparent text-body font-semibold text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[state=active]:border-orange-500 data-[state=active]:font-extrabold data-[state=active]:text-foreground"
          >
            {tab.label}
          </Radix.Trigger>
        ))}
      </Radix.List>
      <Radix.Content value={value} className="outline-hidden">
        {children}
      </Radix.Content>
    </Radix.Root>
  )
}
