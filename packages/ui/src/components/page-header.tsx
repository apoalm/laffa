import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '../lib/utils'
import { Button } from './button'

type PageHeaderProps = {
  title?: string
  onBack?: () => void
  /** Shows a spinner instead of the arrow while going back takes time. */
  backPending?: boolean
  backLabel: string
  end?: ReactNode
}

/** With a title it is the white header card; without one, bare controls on the page. */
export function PageHeader({ title, onBack, backPending, backLabel, end }: PageHeaderProps) {
  return (
    <header className={cn('flex min-h-12 items-center gap-2', title && 'rounded-xl bg-card p-2 shadow-sm')}>
      {onBack && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={backLabel}
          loading={backPending}
          onClick={onBack}
          className={cn(!title && '-ms-2')}
        >
          {!backPending && <ArrowLeft aria-hidden className="rtl:-scale-x-100" />}
        </Button>
      )}
      {title && <h1 className={cn('min-w-0 text-title font-extrabold', !onBack && 'ps-2')}>{title}</h1>}
      {end && <div className="ms-auto flex items-center gap-2">{end}</div>}
    </header>
  )
}
