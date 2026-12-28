import { CircleAlert, Info, type LucideIcon, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '../lib/utils'

const tones = {
  error: { box: 'border border-red-200 bg-red-50 text-red-700', Icon: CircleAlert },
  warning: { box: 'bg-yellow-100 text-yellow-900', Icon: TriangleAlert },
  info: { box: 'bg-navy-50 text-navy-800', Icon: Info },
}

type NoticeProps = {
  tone: keyof typeof tones
  title?: string
  /** Instead of the icon of its tone. */
  icon?: LucideIcon
  children: ReactNode
}

export function Notice({ tone, title, icon, children }: NoticeProps) {
  const { box } = tones[tone]
  const Icon = icon ?? tones[tone].Icon
  return (
    <div role="note" className={cn('flex gap-3 rounded-xl px-4 py-3 text-small', box)}>
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 wrap-anywhere">
        {title && <p className="text-option font-extrabold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  )
}
