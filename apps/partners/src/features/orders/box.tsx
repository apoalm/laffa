import type { ReactNode } from 'react'

/** A card on a phone. A wide screen has the panel around it already. */
export const Box = ({ children }: { children: ReactNode }) => (
  <div className="min-w-0 rounded-xl bg-card p-4 shadow-sm lg:bg-background lg:shadow-none">{children}</div>
)
