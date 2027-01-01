import { cn } from '@laffa/ui/lib/utils'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type SettingsRowProps = {
  icon: LucideIcon
  label: string
  /** Under the name. */
  hint?: ReactNode
  children?: ReactNode
}

/** One line of the account page: an icon and a name, with a value or a button at the end. */
export function SettingsRow({ icon: Icon, label, hint, children }: SettingsRowProps) {
  return (
    <span className={cn('flex min-h-14 items-center gap-3 px-4', hint && 'py-2')}>
      <Icon aria-hidden className="size-5 shrink-0" />
      {hint ? (
        <span className="min-w-0">
          {label}
          <span className="block text-hint text-muted-foreground">{hint}</span>
        </span>
      ) : (
        label
      )}
      <span className={cn('ms-auto flex items-center gap-3', hint && 'shrink-0')}>{children}</span>
    </span>
  )
}
