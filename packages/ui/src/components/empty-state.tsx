import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '../lib/utils'

const tones = {
  orange: 'bg-orange-50 text-orange-600',
  red: 'bg-red-50 text-red-600',
  navy: 'bg-navy-50 text-navy-600',
}

const shapes = {
  tile: { box: 'size-18 -rotate-4 rounded-t-tile rounded-b-xl', icon: 'size-8' },
  circle: { box: 'size-16 rounded-full', icon: 'size-7' },
}

// 'card' is for a state inside a card, such as the guest account. 'page' is for a state that is the
// whole screen, such as a suspended account.
const sizes = {
  default: { Title: 'h2', title: 'mt-4 text-h3', description: 'text-option' },
  card: { Title: 'h2', title: 'mt-3 text-title font-extrabold', description: 'text-option' },
  page: { Title: 'h1', title: 'mt-4 text-h2', description: 'text-body' },
} as const

type EmptyStateProps = {
  size?: keyof typeof sizes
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
  size = 'default',
  title,
  description,
  action,
}: EmptyStateProps) {
  const { Title, ...text } = sizes[size]
  return (
    <div className="flex flex-col items-center text-center">
      <div className={cn('flex items-center justify-center', shapes[shape].box, tones[tone])}>
        <Icon aria-hidden className={shapes[shape].icon} />
      </div>
      <Title className={text.title}>{title}</Title>
      {description && <p className={cn('mt-2 max-w-70 text-muted-foreground', text.description)}>{description}</p>}
      {action && <div className="mt-4 flex w-full justify-center">{action}</div>}
    </div>
  )
}
