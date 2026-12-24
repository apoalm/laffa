import type { ReactNode } from 'react'

import { Button } from './button'
import { FieldError } from './field-error'
import { Sheet } from './sheet'

type ConfirmSheetProps = {
  open: boolean
  onOpenChange(open: boolean): void
  title: string
  hint?: string
  confirmLabel: string
  cancelLabel: string
  /** For something that hurts, such as suspending an account. */
  danger?: boolean
  pending?: boolean
  error?: string
  onConfirm(): void
  /** Fields that the decision needs. */
  children?: ReactNode
}

/** Asks before something that others will notice. It stays open until the work is done. */
export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  hint,
  confirmLabel,
  cancelLabel,
  danger,
  pending,
  error,
  onConfirm,
  children,
}: ConfirmSheetProps) {
  const change = (next: boolean) => {
    if (!pending) onOpenChange(next)
  }
  return (
    <Sheet open={open} onOpenChange={change} title={title} hint={hint}>
      {children}
      {error && <FieldError id="confirm-error">{error}</FieldError>}
      <div className="flex flex-col gap-2 pt-2">
        <Button type="button" variant={danger ? 'destructive' : 'default'} block loading={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
        <Button type="button" variant="ghost" block onClick={() => change(false)}>
          {cancelLabel}
        </Button>
      </div>
    </Sheet>
  )
}
