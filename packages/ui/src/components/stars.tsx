import { Star } from 'lucide-react'

import { cn } from '../lib/utils'

/** Stars that somebody gave. A half counts for the nearest whole. */
export function Stars({ value, label, size = 'sm' }: { value: number; /** "4 stars" */ label: string; size?: 'sm' | 'default' }) {
  const filled = Math.round(value)
  return (
    <span role="img" aria-label={label} className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden
          className={cn(size === 'sm' ? 'size-4' : 'size-5', star <= filled ? 'fill-yellow-500 text-yellow-500' : 'fill-sand-200 text-sand-500')}
        />
      ))}
    </span>
  )
}
