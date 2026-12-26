import type { ReactNode } from 'react'

/** Boxes beside each other in a panel, two where both have room for a phone number, and one under the other where not. */
export const Columns = ({ children }: { children: ReactNode }) => (
  <div className="@container shrink-0">
    <div className="grid gap-4 @md:grid-cols-2">{children}</div>
  </div>
)
