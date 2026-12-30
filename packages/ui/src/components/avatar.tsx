import { useState } from 'react'

import { cn } from '../lib/utils'

type AvatarProps = {
  name: string
  /** Missing if there is no photo. */
  src: string | undefined
  /** Its size. */
  className?: string
}

/** The face of somebody, or the first letter of their name. */
export function Avatar({ name, src, className }: AvatarProps) {
  const [broken, setBroken] = useState<string>()
  const look = cn('size-14 shrink-0 rounded-full', className)
  if (src && src !== broken) return <img src={src} alt={name} onError={() => setBroken(src)} className={cn(look, 'bg-navy-100 object-cover')} />
  return (
    <span aria-hidden className={cn(look, 'flex items-center justify-center bg-purple-600 text-h3 text-white')}>
      {[...name.trim()][0]}
    </span>
  )
}
