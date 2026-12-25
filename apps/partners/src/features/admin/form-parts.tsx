import { FieldError } from '@laffa/ui/components/field-error'
import { Switch } from '@laffa/ui/components/switch'
import type { ReactNode } from 'react'

/** A visible title over a group of choices, which has the same name for screen readers itself. */
export function Labelled({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p aria-hidden className="text-small font-semibold">
        {label}
      </p>
      {children}
      {error ? <FieldError id="choice-error">{error}</FieldError> : hint && <p className="text-hint text-muted-foreground">{hint}</p>}
    </div>
  )
}

type SwitchRowProps = { label: string; hint?: string; checked: boolean; onChange(checked: boolean): void }

export function SwitchRow({ label, hint, checked, onChange }: SwitchRowProps) {
  return (
    <div className="flex items-center gap-4 border-b border-sand-200 py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p aria-hidden className="text-option font-extrabold">
          {label}
        </p>
        {hint && <p className="text-hint text-muted-foreground">{hint}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} label={label} />
    </div>
  )
}
