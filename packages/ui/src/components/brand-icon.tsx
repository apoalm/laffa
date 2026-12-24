import { type IconName, isIconName } from '@laffa/shared'
import {
  Apple, Baby, Beef, Bike, BookOpen, BrickWall, Cake, Car, Carrot, Coffee, Croissant, CupSoda, Drill, Droplet, Drumstick, Dumbbell,
  Egg, Fence, Fish, Flame, Flower2, Gamepad2, Gem, Gift, Grid2x2, Hammer, Headphones, IceCreamCone, KeyRound, Laptop, Leaf,
  type LucideIcon, type LucideProps, Megaphone, Milk, PaintRoller, PawPrint, PencilRuler, Percent, Pill, Pizza, Sandwich,
  SatelliteDish, Scissors, Shirt, ShoppingBag, ShoppingCart, Smartphone, Snowflake, Sofa, Soup, Sparkle, SprayCan, Stethoscope,
  Store, Truck, Tv, Utensils, WashingMachine, Wheat, Wrench, Zap,
} from 'lucide-react'

const ICONS: Record<IconName, LucideIcon> = {
  utensils: Utensils, soup: Soup, pizza: Pizza, sandwich: Sandwich, drumstick: Drumstick, beef: Beef, fish: Fish, egg: Egg, milk: Milk,
  croissant: Croissant, cake: Cake, 'ice-cream-cone': IceCreamCone, coffee: Coffee, 'cup-soda': CupSoda, apple: Apple, carrot: Carrot,
  wheat: Wheat, leaf: Leaf, 'shopping-cart': ShoppingCart, 'shopping-bag': ShoppingBag, store: Store, pill: Pill,
  stethoscope: Stethoscope, 'spray-can': SprayCan, sparkle: Sparkle, scissors: Scissors, shirt: Shirt, baby: Baby,
  smartphone: Smartphone, headphones: Headphones, laptop: Laptop, tv: Tv, 'gamepad-2': Gamepad2, 'book-open': BookOpen,
  'pencil-ruler': PencilRuler, gift: Gift, 'flower-2': Flower2, 'paw-print': PawPrint, gem: Gem, sofa: Sofa, dumbbell: Dumbbell,
  car: Car, bike: Bike, truck: Truck, wrench: Wrench, hammer: Hammer, droplet: Droplet, zap: Zap, 'paint-roller': PaintRoller,
  snowflake: Snowflake, 'grid-2x2': Grid2x2, 'washing-machine': WashingMachine, 'satellite-dish': SatelliteDish, drill: Drill,
  flame: Flame, 'key-round': KeyRound, 'brick-wall': BrickWall, fence: Fence, percent: Percent, megaphone: Megaphone,
}

/** The icon that an admin chose. A name that is not known here, such as one from a newer version, is a store. */
export function BrandIcon({ name, ...props }: Omit<LucideProps, 'name'> & { name: string | null }) {
  const Icon = isIconName(name) ? ICONS[name] : Store
  return <Icon aria-hidden {...props} />
}
