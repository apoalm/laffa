import { type BrandColor, brandColors } from '../lib/brand-colors'
import { cn } from '../lib/utils'
import { BrandIcon } from './brand-icon'

export type BannerSlideProps = {
  color: BrandColor
  title: string
  subtitle?: string | null
  badge?: string | null
  button?: string | null
  icon: string | null
  /** In the place of the icon. */
  imageUrl?: string | null
  /** The small one, for a list, has only the title and the picture. The large one grows with a wide screen. */
  size?: 'sm' | 'default' | 'lg'
}

/** One slide of the home page. It is only a picture: whoever shows it makes it a link. */
export function BannerSlide({ color, title, subtitle, badge, button, icon, imageUrl, size }: BannerSlideProps) {
  const look = brandColors[color]
  const isLarge = size === 'lg'
  const picture = (
    <span
      className={cn(
        'flex aspect-square w-[36%] shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/40',
        isLarge && 'lg:w-[24%]',
      )}
    >
      {imageUrl ? <img src={imageUrl} alt="" className="size-full object-cover" /> : <BrandIcon name={icon} className="size-1/2" />}
    </span>
  )
  if (size === 'sm') {
    return (
      <span className={cn('flex aspect-2/1 items-center justify-between gap-1 overflow-hidden rounded-lg px-2.5', look.solid, look.ink)}>
        <span className="line-clamp-2 min-w-0 text-hint font-extrabold wrap-anywhere">{title}</span>
        {picture}
      </span>
    )
  }
  return (
    <div
      className={cn(
        'flex aspect-2/1 items-center justify-between gap-3 overflow-hidden rounded-2xl p-5',
        isLarge && 'lg:aspect-3/1 lg:px-24',
        look.solid,
        look.ink,
      )}
    >
      <div className={cn('flex min-w-0 flex-col items-start gap-1', isLarge && 'lg:gap-3')}>
        {badge && <span className={cn('max-w-full truncate rounded-full px-2.5 text-caption', look.badge)}>{badge}</span>}
        <p className={cn('line-clamp-2 text-h3 wrap-anywhere', isLarge && 'lg:text-display')}>{title}</p>
        {subtitle && <p className={cn('line-clamp-1 text-small', isLarge && 'lg:text-body')}>{subtitle}</p>}
        {button && (
          <span className="mt-1 max-w-full truncate rounded-full bg-white px-4 py-1 text-small font-extrabold text-navy-800">{button}</span>
        )}
      </div>
      {picture}
    </div>
  )
}
