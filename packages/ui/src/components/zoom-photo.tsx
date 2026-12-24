import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'

import { cn } from '../lib/utils'
import { Button } from './button'

type ZoomPhotoProps = {
  label: string
  src: string
  openLabel: string
  closeLabel: string
  /** The link does not work, for example because it has expired. */
  onError(): void
  /** For the small photo, such as its height. */
  className?: string
}

/** A photo that fills the screen when it is pressed, for reading what is on it. */
export function ZoomPhoto({ label, src, openLabel, closeLabel, onError, className }: ZoomPhotoProps) {
  return (
    <Dialog.Root>
      <Dialog.Trigger
        aria-label={openLabel}
        className="block w-full cursor-zoom-in overflow-hidden rounded-lg bg-navy-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <img src={src} alt="" onError={onError} className={cn('w-full object-cover', className)} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-900 p-4 outline-hidden"
        >
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          <img src={src} alt={label} onError={onError} className="max-h-full max-w-full object-contain" />
          <Dialog.Close asChild>
            <Button type="button" variant="secondary" size="icon" aria-label={closeLabel} className="absolute end-4 top-4">
              <X aria-hidden />
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
