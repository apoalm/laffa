/**
 * The icons an admin can pick for a section, a trade or a banner, by their name in lucide. The database
 * stores the name. A new one is added here and in packages/ui/src/components/brand-icon.tsx.
 */
export const ICON_NAMES = [
  // Food
  'utensils', 'soup', 'pizza', 'sandwich', 'drumstick', 'beef', 'fish', 'egg', 'milk', 'croissant', 'cake', 'ice-cream-cone',
  'coffee', 'cup-soda', 'apple', 'carrot', 'wheat', 'leaf',
  // Shops
  'shopping-cart', 'shopping-bag', 'store', 'pill', 'stethoscope', 'spray-can', 'sparkle', 'scissors', 'shirt', 'baby',
  'smartphone', 'headphones', 'laptop', 'tv', 'gamepad-2', 'book-open', 'pencil-ruler', 'gift', 'flower-2', 'paw-print',
  'gem', 'sofa', 'dumbbell', 'car', 'bike', 'truck',
  // Trades
  'wrench', 'hammer', 'droplet', 'zap', 'paint-roller', 'snowflake', 'grid-2x2', 'washing-machine', 'satellite-dish',
  'drill', 'flame', 'key-round', 'brick-wall', 'fence',
  // Offers
  'percent', 'megaphone',
] as const

export type IconName = (typeof ICON_NAMES)[number]

export const isIconName = (value: unknown): value is IconName => (ICON_NAMES as readonly unknown[]).includes(value)
