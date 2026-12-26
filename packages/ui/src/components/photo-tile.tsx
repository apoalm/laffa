import { Camera, Image, LoaderCircle, RotateCw, TriangleAlert, X } from 'lucide-react'

import { cn } from '../lib/utils'
import type { UploadState } from './upload-field'

type PhotoTileProps = {
  state: UploadState
  onPick(file: File): void
  onRetry(): void
  /** Stops a running upload, or takes the photo away. */
  onRemove(): void
  texts: { add: string; running: string; done: string; failed: string; remove: string }
}

const TILE = 'flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-xl'

/** One small photo of a few. What is wrong with it is up to the form to say. */
export function PhotoTile({ state, onPick, onRetry, onRemove, texts }: PhotoTileProps) {
  const { status, previewUrl, canRetry } = state
  if (status === 'empty') {
    return (
      <label
        className={cn(
          TILE,
          'cursor-pointer border-[1.5px] border-dashed border-input bg-card has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
        )}
      >
        <Camera aria-hidden className="size-5" />
        <input
          type="file"
          accept="image/*"
          aria-label={texts.add}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Otherwise choosing the same photo again would change nothing.
            event.target.value = ''
            if (file) onPick(file)
          }}
        />
      </label>
    )
  }
  const photo = previewUrl ? <img src={previewUrl} alt="" className="size-full object-cover" /> : <Image aria-hidden className="size-6" />
  const cover = 'absolute inset-0 flex items-center justify-center rounded-xl bg-scrim text-white'
  return (
    <div className="relative">
      <div className={cn(TILE, 'bg-sand-300 text-sand-700', status === 'failed' && 'border-[1.5px] border-danger')}>{photo}</div>
      {status === 'failed' && canRetry && (
        <button type="button" aria-label={texts.failed} onClick={onRetry} className={cn(cover, 'cursor-pointer focus-visible:outline-2 focus-visible:outline-ring')}>
          <RotateCw aria-hidden className="size-6" />
        </button>
      )}
      {status === 'failed' && !canRetry && (
        <span className={cover}>
          <TriangleAlert aria-hidden className="size-6" />
        </span>
      )}
      {status === 'running' && (
        <span className={cover}>
          <LoaderCircle aria-hidden className="size-6 animate-spin" />
        </span>
      )}
      {status !== 'failed' && (
        <span role="status" className="sr-only">
          {status === 'running' ? texts.running : texts.done}
        </span>
      )}
      <button
        type="button"
        aria-label={texts.remove}
        onClick={onRemove}
        className="absolute -end-4 -top-4 flex size-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex size-6 items-center justify-center rounded-full bg-card shadow-md">
          <X aria-hidden className="size-3.5" />
        </span>
      </button>
    </div>
  )
}
