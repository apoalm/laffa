import type { BrandColor } from '../lib/brand-colors'
import { brandColors } from '../lib/brand-colors'
import { cn } from '../lib/utils'
import { BrandIcon } from './brand-icon'

const sizes = {
  xs: { box: 'size-8 rounded-t-xl rounded-b-lg', icon: 'size-4' },
  sm: { box: 'size-11 rounded-t-2xl rounded-b-lg', icon: 'size-5' },
  lg: { box: 'size-17 rounded-t-tile rounded-b-xl', icon: 'size-7.5' },
}

type SectionTileProps = {
  color: BrandColor
  icon: string | null
  size?: keyof typeof sizes
  /** Leans to the other side. In a row, every second one does. */
  flip?: boolean
}

/** The square of a section, as the home page shows it, or of a trade. */
export function SectionTile({ color, icon, size = 'lg', flip }: SectionTileProps) {
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center text-white', flip ? 'rotate-4' : '-rotate-4', sizes[size].box, brandColors[color].solid)}
    >
      <BrandIcon name={icon} strokeWidth={1.75} className={sizes[size].icon} />
    </span>
  )
}
