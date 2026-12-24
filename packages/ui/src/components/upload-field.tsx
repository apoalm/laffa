import { type LucideIcon, Trash2, TriangleAlert, X } from 'lucide-react'
import { useId } from 'react'

import { cn } from '../lib/utils'
import { Button } from './button'

export type UploadState = {
  status: 'empty' | 'running' | 'done' | 'failed'
  previewUrl?: string
  /** What is wrong with the photo, in the place of the general text. */
  error?: string
  /** The photo is fine, and only the connection was not. */
  canRetry?: boolean
}

type UploadFieldProps = {
  label: string
  hint: string
  icon: LucideIcon
  state: UploadState
  /** What the form says about it, such as that it is missing. */
  error?: string
  onPick(file: File): void
  onRetry(): void
  /** Stops a running upload, or takes the photo away. */
  onRemove(): void
  texts: { running: string; done: string; failed: string; cancel: string; remove: string }
}

/** One photo. The phone offers its camera and its photos. */
export function UploadField({ label, hint, icon: Icon, state, error, onPick, onRetry, onRemove, texts }: UploadFieldProps) {
  const id = useId()
  const { status, previewUrl } = state
  const failure = status === 'failed' ? (state.error ?? texts.failed) : error
  const box = cn(
    'relative flex min-h-19 w-full items-center gap-3 rounded-xl border-[1.5px] p-3 text-start',
    failure ? 'border-danger bg-red-50' : status === 'empty' ? 'border-dashed border-input' : 'border-border',
  )
  const text = (line: string, tone: string) => (
    <span className="min-w-0 flex-1">
      <span className="block text-option font-extrabold">{label}</span>{' '}
      <span id={`${id}-line`} className={cn('block text-hint', tone)}>
        {line}
      </span>
    </span>
  )
  const icon = (
    <span
      className={cn(
        'flex size-12 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-600',
        failure && 'bg-card text-danger',
      )}
    >
      {failure ? <TriangleAlert aria-hidden className="size-5" /> : <Icon aria-hidden className="size-5" />}
    </span>
  )

  if (status === 'running' || status === 'done') {
    return (
      <div className={box}>
        {previewUrl ? <img src={previewUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover" /> : icon}
        <div role="status" className="min-w-0 flex-1">
          <span className="flex">
            {status === 'done' ? text(texts.done, 'font-semibold text-success') : text(texts.running, 'text-muted-foreground')}
          </span>
          {status === 'running' && (
            <span aria-hidden className="mt-2 block h-1 overflow-hidden rounded-full bg-navy-100">
              <span className="block h-full w-1/2 animate-skeleton rounded-full bg-navy-500 motion-reduce:animate-none" />
            </span>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={status === 'done' ? texts.remove : texts.cancel}
          onClick={onRemove}
          className="text-muted-foreground"
        >
          {status === 'done' ? <Trash2 aria-hidden /> : <X aria-hidden />}
        </Button>
      </div>
    )
  }

  if (status === 'failed' && state.canRetry) {
    return (
      <button
        type="button"
        onClick={onRetry}
        className={cn(box, 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring')}
      >
        {icon}
        {text(state.error ?? texts.failed, 'font-semibold text-danger')}
      </button>
    )
  }

  return (
    <label
      className={cn(
        box,
        'cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
      )}
    >
      {icon}
      {text(failure ?? hint, failure ? 'font-semibold text-danger' : 'text-muted-foreground')}
      <input
        type="file"
        accept="image/*"
        aria-invalid={failure ? true : undefined}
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
