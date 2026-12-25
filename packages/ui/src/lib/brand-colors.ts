export type BrandColor = 'yellow' | 'orange' | 'purple' | 'teal' | 'navy'

/** The five colors of sections and banners, and the ink that can be read on each. `cover` is for a store or an item without a photo. */
export const brandColors: Record<BrandColor, { solid: string; ink: string; badge: string; cover: string }> = {
  yellow: { solid: 'bg-yellow-500', ink: 'text-navy-800', badge: 'bg-navy-800/12', cover: 'bg-yellow-100 text-yellow-700' },
  orange: { solid: 'bg-orange-500', ink: 'text-navy-800', badge: 'bg-navy-800/12', cover: 'bg-orange-100 text-orange-700' },
  purple: { solid: 'bg-purple-600', ink: 'text-white', badge: 'bg-white/20', cover: 'bg-purple-100 text-purple-700' },
  teal: { solid: 'bg-teal-500', ink: 'text-white', badge: 'bg-white/20', cover: 'bg-teal-100 text-teal-700' },
  navy: { solid: 'bg-navy-800', ink: 'text-white', badge: 'bg-white/20', cover: 'bg-navy-100 text-navy-700' },
}
