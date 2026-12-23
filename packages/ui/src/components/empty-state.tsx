import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '../lib/utils'

const tones = {
  orange: 'bg-orange-50 text-orange-600',
  red: 'bg-red-50 text-red-600',
  navy: 'bg-navy-50 text-navy-600',
}

const shapes = {
  tile: 'size-18 -rotate-4 rounded-t-tile rounded-b-xl',
  circle: 'size-16 rounded-full',
}

type EmptyStateProps = {
  icon: LucideIcon
  tone?: keyof typeof tones
  shape?: keyof typeof shapes
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({
  icon: Icon,
  tone = 'orange',
  shape = 'tile',
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className={cn('flex items-center justify-center', shapes[shape], tones[tone])}>
        <Icon aria-hidden className="size-7" />
      </div>
      <h2 className="text-h3">{title}</h2>
      {description && <p className="max-w-70 text-option text-muted-foreground">{description}</p>}
      {action}
    </div>
  )
}
