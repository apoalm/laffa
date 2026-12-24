import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { type ReactNode, useRef } from 'react'

import { Button } from './button'

type SheetProps = {
  open: boolean
  onOpenChange(open: boolean): void
  title: string
  hint?: string
  /** Name of the button in the corner. Without it, the children have to offer a way out. */
  closeLabel?: string
  children: ReactNode
}

/** Comes from the bottom on a phone, and stands in the middle of a wider screen. */
export function Sheet({ open, onOpenChange, title, hint, closeLabel, children }: SheetProps) {
  const opener = useRef<Element | null>(null)
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <Dialog.Content
          // Radix warns about a missing description unless it is left out on purpose.
          {...(hint ? {} : { 'aria-describedby': undefined })}
          // Radix gives the focus back only to a trigger of its own.
          onOpenAutoFocus={() => {
            opener.current = document.activeElement
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (opener.current instanceof HTMLElement) opener.current.focus()
          }}
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] w-full max-w-phone flex-col gap-3 overflow-y-auto rounded-t-3xl bg-card px-4 pt-3 pb-5 text-card-foreground shadow-sheet outline-hidden md:inset-y-0 md:my-auto md:h-fit md:rounded-dialog md:p-6 md:shadow-md"
        >
          <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-sand-400 md:hidden" />
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-h3 wrap-anywhere">{title}</Dialog.Title>
              {hint && <Dialog.Description className="text-hint text-muted-foreground">{hint}</Dialog.Description>}
            </div>
            {closeLabel && (
              <Dialog.Close asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={closeLabel} className="-me-2 -mt-1">
                  <X aria-hidden />
                </Button>
              </Dialog.Close>
            )}
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
