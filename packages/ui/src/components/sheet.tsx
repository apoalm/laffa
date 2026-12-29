import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { type ReactNode, useRef } from 'react'

import { cn } from '../lib/utils'
import { Button } from './button'

type SheetProps = {
  open: boolean
  onOpenChange(open: boolean): void
  title: string
  hint?: string
  /** Name of the button in the corner. Without it, the children have to offer a way out. */
  closeLabel?: string
  /** For a form, which needs more room on a wide screen. */
  isRoomy?: boolean
  /** A photo across the top. */
  picture?: ReactNode
  /** Where the focus goes once it is closed, if not back to what opened it. */
  nextFocus?(): HTMLElement | null
  /** Stays at the bottom while the rest scrolls. */
  footer?: ReactNode
  children: ReactNode
}

/** Comes from the bottom on a phone, and stands in the middle of a wider screen. */
export function Sheet({ open, onOpenChange, title, hint, closeLabel, isRoomy, picture, nextFocus, footer, children }: SheetProps) {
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
            const next = nextFocus?.() ?? opener.current
            if (next instanceof HTMLElement) next.focus()
          }}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85dvh] w-full max-w-phone flex-col overflow-hidden rounded-t-3xl bg-card text-card-foreground shadow-sheet outline-hidden md:inset-y-0 md:my-auto md:h-fit md:rounded-dialog md:shadow-md',
            picture && 'max-h-[94dvh]',
            (picture || isRoomy) && 'md:max-w-120',
          )}
        >
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-5 md:p-6">
            {picture ? (
              <div className="relative -mx-4 -mt-3 shrink-0 md:-mx-6 md:-mt-6">
                {picture}
                <span aria-hidden className="absolute inset-x-0 top-3 mx-auto h-1 w-10 rounded-full bg-card md:hidden" />
              </div>
            ) : (
              <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-sand-400 md:hidden" />
            )}
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Dialog.Title className="text-h3 wrap-anywhere">
                  <bdi>{title}</bdi>
                </Dialog.Title>
                {hint && <Dialog.Description className="text-hint text-muted-foreground">{hint}</Dialog.Description>}
              </div>
              {closeLabel && (
                <Dialog.Close asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={closeLabel}
                    className={picture ? 'absolute end-3 top-3 bg-card shadow-md' : '-me-2 -mt-1'}
                  >
                    <X aria-hidden />
                  </Button>
                </Dialog.Close>
              )}
            </div>
            {children}
          </div>
          {footer && <div className="shrink-0 border-t px-4 py-3 md:px-6">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
