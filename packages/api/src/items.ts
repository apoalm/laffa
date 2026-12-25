import type { Database } from '@laffa/shared'

// What the menu of a merchant and the menu that customers see have in common.

type Tables = Database['public']['Tables']

export type ProductSummary = {
  id: string
  categoryId: string
  name: string
  nameEn: string | null
  imagePath: string | null
  unit: Database['public']['Enums']['sale_unit']
  priceCents: number
  isAvailable: boolean
}

export type ProductOption = { id: string; name: string; nameEn: string | null; priceCents: number; isAvailable: boolean }
export type ProductGroup = {
  id: string
  name: string
  nameEn: string | null
  minSelect: number
  maxSelect: number
  options: ProductOption[]
}

export const SUMMARY = 'id, category_id, name, name_en, image_path, sale_unit, price_cents, is_available'
type SummaryRow = Pick<
  Tables['products']['Row'],
  'id' | 'category_id' | 'name' | 'name_en' | 'image_path' | 'sale_unit' | 'price_cents' | 'is_available'
>
export const toSummary = (row: SummaryRow): ProductSummary => ({
  id: row.id,
  categoryId: row.category_id,
  name: row.name,
  nameEn: row.name_en,
  imagePath: row.image_path,
  unit: row.sale_unit,
  priceCents: row.price_cents,
  isAvailable: row.is_available,
})

const byPosition = (a: { position: number; id: string }, b: { position: number; id: string }) =>
  a.position - b.position || a.id.localeCompare(b.id)

export const GROUPS = `groups:product_option_groups(id, name, name_en, min_select, max_select, position,
  options:product_options(id, name, name_en, price_cents, is_available, position))` as const
type GroupRow = Pick<Tables['product_option_groups']['Row'], 'id' | 'name' | 'name_en' | 'min_select' | 'max_select' | 'position'> & {
  options: Pick<Tables['product_options']['Row'], 'id' | 'name' | 'name_en' | 'price_cents' | 'is_available' | 'position'>[]
}
export const toGroups = (rows: GroupRow[]): ProductGroup[] =>
  rows.toSorted(byPosition).map((group) => ({
    id: group.id,
    name: group.name,
    nameEn: group.name_en,
    minSelect: group.min_select,
    maxSelect: group.max_select,
    options: group.options.toSorted(byPosition).map((option) => ({
      id: option.id,
      name: option.name,
      nameEn: option.name_en,
      priceCents: option.price_cents,
      isAvailable: option.is_available,
    })),
  }))
