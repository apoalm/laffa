import type { LucideIcon } from 'lucide-react'
import { AlertDialog } from 'radix-ui'
import type { ReactNode } from 'react'

import { cn } from '../lib/utils'
import { Button } from './button'

const tones = { orange: 'bg-orange-50 text-orange-600', navy: 'bg-navy-50 text-navy-600', red: 'bg-red-50 text-red-600' }

type ConfirmDialogProps = {
  open: boolean
  onOpenChange(open: boolean): void
  icon: LucideIcon
  tone?: keyof typeof tones
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm(): void
  /** Without it there is one answer only. */
  cancelLabel?: string
  pending?: boolean
}

/** A question in the middle of the screen, which has to be answered. */
export function ConfirmDialog({
  open,
  onOpenChange,
  icon: Icon,
  tone = 'orange',
  title,
  children,
  confirmLabel,
  onConfirm,
  cancelLabel,
  pending,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <AlertDialog.Content className="fixed inset-x-4 inset-y-0 z-50 m-auto flex h-fit max-h-[85dvh] max-w-90 flex-col items-start gap-2 overflow-y-auto rounded-dialog bg-card p-6 text-card-foreground shadow-md outline-hidden">
          <span className={cn('mb-1 flex size-14 shrink-0 -rotate-4 items-center justify-center rounded-t-tile rounded-b-xl', tones[tone])}>
            <Icon aria-hidden className="size-6" />
          </span>
          <AlertDialog.Title className="text-h3 wrap-anywhere">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-option text-muted-foreground wrap-anywhere">{children}</AlertDialog.Description>
          <div className="mt-2 flex w-full flex-col gap-1">
            <Button type="button" block loading={pending} onClick={onConfirm}>
              {confirmLabel}
            </Button>
            {cancelLabel && (
              <Button type="button" variant="ghost" block disabled={pending} onClick={() => onOpenChange(false)}>
                {cancelLabel}
              </Button>
            )}
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
