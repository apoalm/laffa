export type BrandColor = 'yellow' | 'orange' | 'purple' | 'teal' | 'navy'

/** The five colors of sections and banners, and the ink that can be read on each. */
export const brandColors: Record<BrandColor, { solid: string; ink: string; badge: string }> = {
  yellow: { solid: 'bg-yellow-500', ink: 'text-navy-800', badge: 'bg-navy-800/12' },
  orange: { solid: 'bg-orange-500', ink: 'text-navy-800', badge: 'bg-navy-800/12' },
  purple: { solid: 'bg-purple-600', ink: 'text-white', badge: 'bg-white/20' },
  teal: { solid: 'bg-teal-500', ink: 'text-white', badge: 'bg-white/20' },
  navy: { solid: 'bg-navy-800', ink: 'text-white', badge: 'bg-white/20' },
}
