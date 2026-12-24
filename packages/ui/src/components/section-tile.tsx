import type { BrandColor } from '../lib/brand-colors'
import { brandColors } from '../lib/brand-colors'
import { cn } from '../lib/utils'
import { BrandIcon } from './brand-icon'

const sizes = {
  sm: { box: 'size-11 rounded-t-2xl rounded-b-lg', icon: 'size-5' },
  lg: { box: 'size-17 rounded-t-tile rounded-b-xl', icon: 'size-7.5' },
}

/** The square of a section, as the home page shows it. */
export function SectionTile({ color, icon, size = 'lg' }: { color: BrandColor; icon: string; size?: keyof typeof sizes }) {
  return (
    <span
      className={cn('flex shrink-0 -rotate-4 items-center justify-center text-white', sizes[size].box, brandColors[color].solid)}
    >
      <BrandIcon name={icon} strokeWidth={1.75} className={sizes[size].icon} />
    </span>
  )
}
