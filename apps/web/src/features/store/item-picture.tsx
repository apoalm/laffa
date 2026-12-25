import type { Section, StoreProduct } from '@laffa/api'
import { BrandIcon } from '@laffa/ui/components/brand-icon'
import { brandColors } from '@laffa/ui/lib/brand-colors'
import { cn } from '@laffa/ui/lib/utils'

import { imageUrl } from '../../env'

const SIZES = { default: 'size-26', sm: 'size-14' }

type ItemPictureProps = {
  product: Pick<StoreProduct, 'imagePath'>
  section: Pick<Section, 'color' | 'icon'> | undefined
  size?: keyof typeof SIZES
  dim?: boolean
}

/** The photo of an item, or the icon of its section. */
export function ItemPicture({ product, section, size = 'default', dim }: ItemPictureProps) {
  const { cover } = brandColors[section?.color ?? 'navy']
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-xl',
        cover,
        SIZES[size],
        dim && 'opacity-45 grayscale',
      )}
    >
      {product.imagePath ? (
        <img src={imageUrl(product.imagePath)} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <BrandIcon name={section?.icon ?? null} strokeWidth={1.75} className="size-2/5 opacity-60" />
      )}
    </span>
  )
}
