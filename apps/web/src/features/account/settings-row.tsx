import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** One line of the account page: an icon and a name, with a value or a button at the end. */
export function SettingsRow({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <span className="flex min-h-14 items-center gap-3 px-4">
      <Icon aria-hidden className="size-5 shrink-0" />
      {label}
      <span className="ms-auto flex items-center gap-3">{children}</span>
    </span>
  )
}
