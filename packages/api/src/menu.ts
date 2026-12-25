import { AppError, type Database, type ProductValues } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, sendOne, supabaseCodeOf } from './client'
import { sendAll } from './pages'

type Enums = Database['public']['Enums']

export type Category = { id: string; name: string; nameEn: string | null; isHidden: boolean; position: number }

export type ProductSummary = {
  id: string
  categoryId: string
  name: string
  nameEn: string | null
  imagePath: string | null
  unit: Enums['sale_unit']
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
export type Product = ProductSummary & { description: string | null; requiresPrescription: boolean; groups: ProductGroup[]; updatedAt: string }

/** The key of everything on the menu. */
export const MENU_KEY = ['menu']
export const CATEGORIES_KEY = [...MENU_KEY, 'categories']
export const PRODUCTS_KEY = [...MENU_KEY, 'products']

const byPosition = (a: { position: number; id: string }, b: { position: number; id: string }) =>
  a.position - b.position || a.id.localeCompare(b.id)

/** The hidden ones too: this is for the merchant. */
export function categoriesQuery(client: LaffaClient, storeId: string) {
  return queryOptions({
    queryKey: CATEGORIES_KEY,
    async queryFn(): Promise<Category[]> {
      const { data } = await send(
        client
          .from('store_categories')
          .select('id, name, name_en, is_hidden, position')
          .eq('store_id', storeId)
          .order('position')
          .order('id'),
      )
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        nameEn: row.name_en,
        isHidden: row.is_hidden,
        position: row.position,
      }))
    },
  })
}

const SUMMARY = 'id, category_id, name, name_en, image_path, sale_unit, price_cents, is_available'
type SummaryRow = Pick<
  Database['public']['Tables']['products']['Row'],
  'id' | 'category_id' | 'name' | 'name_en' | 'image_path' | 'sale_unit' | 'price_cents' | 'is_available'
>
const toSummary = (row: SummaryRow): ProductSummary => ({
  id: row.id,
  categoryId: row.category_id,
  name: row.name,
  nameEn: row.name_en,
  imagePath: row.image_path,
  unit: row.sale_unit,
  priceCents: row.price_cents,
  isAvailable: row.is_available,
})

/** Every item of the store, those of one category together and in their order. */
export function productsQuery(client: LaffaClient, storeId: string) {
  return queryOptions({
    queryKey: PRODUCTS_KEY,
    async queryFn(): Promise<ProductSummary[]> {
      const rows = await sendAll((from, to) =>
        client
          .from('products')
          .select(SUMMARY)
          .eq('store_id', storeId)
          .order('category_id')
          .order('position')
          .order('id')
          .range(from, to),
      )
      return rows.map(toSummary)
    },
  })
}

export function productQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...MENU_KEY, 'product', id],
    async queryFn(): Promise<Product> {
      const { data: row } = await send(
        client
          .from('products')
          .select(
            `${SUMMARY}, description, requires_prescription, updated_at,
             groups:product_option_groups(id, name, name_en, min_select, max_select, position,
               options:product_options(id, name, name_en, price_cents, is_available, position))`,
          )
          .eq('id', id)
          .single(),
      ).catch((error: unknown) => {
        const isMissing = error instanceof AppError && supabaseCodeOf(error.cause) === 'PGRST116'
        throw isMissing ? new AppError('item_changed', { cause: error }) : error
      })
      return {
        ...toSummary(row),
        description: row.description,
        requiresPrescription: row.requires_prescription,
        updatedAt: row.updated_at,
        groups: row.groups.toSorted(byPosition).map((group) => ({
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
        })),
      }
    },
  })
}

type SaveProduct = Database['public']['Functions']['save_product']['Args']

/**
 * Saves an item with all its options, or nothing of it. Without an old one it is new. Rejects with "item_changed" if
 * another device saved it after `updatedAt`, exactly as it came: a Date would cut it short. Returns the id.
 */
export async function saveProduct(
  client: LaffaClient,
  { old, values }: { old?: Pick<Product, 'id' | 'updatedAt'>; values: ProductValues },
): Promise<string> {
  const { data } = await send(
    client.rpc('save_product', {
      p_id: old?.id ?? null,
      p_updated_at: old?.updatedAt ?? null,
      p_category_id: values.categoryId,
      p_name: values.name,
      p_name_en: values.nameEn,
      p_description: values.description,
      p_image_path: values.imagePath,
      p_sale_unit: values.unit,
      p_price_cents: values.price,
      p_is_available: values.isAvailable,
      p_requires_prescription: values.requiresPrescription,
      p_groups: values.groups,
      // The generated types do not say that a function takes null.
    } as { [Name in keyof SaveProduct]: SaveProduct[Name] | null } as SaveProduct),
  )
  return data as string
}

export async function setProductAvailable(client: LaffaClient, id: string, isAvailable: boolean): Promise<void> {
  await sendOne(client.from('products').update({ is_available: isAvailable }).eq('id', id).select('id').single())
}

/** Its offers go with it. Orders keep their own copy. */
export async function deleteProduct(client: LaffaClient, id: string): Promise<void> {
  await sendOne(client.from('products').delete().eq('id', id).select('id').single())
}

type CategoryInput = { id?: string; storeId: string; name: string; nameEn: string | null; position: number }

/** Without an id it is new, and gets the position. */
export async function saveCategory(client: LaffaClient, category: CategoryInput): Promise<string> {
  const table = client.from('store_categories')
  const row = { name: category.name, name_en: category.nameEn }
  const request =
    category.id === undefined
      ? table.insert({ ...row, store_id: category.storeId, position: category.position })
      : table.update(row).eq('id', category.id)
  return (await sendOne(request.select('id').single())).id
}

export async function setCategoryHidden(client: LaffaClient, id: string, isHidden: boolean): Promise<void> {
  await sendOne(client.from('store_categories').update({ is_hidden: isHidden }).eq('id', id).select('id').single())
}

/** Rejects with "category_not_empty" while there are items in it. */
export async function deleteCategory(client: LaffaClient, id: string): Promise<void> {
  try {
    await sendOne(client.from('store_categories').delete().eq('id', id).select('id').single())
  } catch (error) {
    // Products point to their category.
    const hasItems = error instanceof AppError && supabaseCodeOf(error.cause) === '23503'
    throw hasItems ? new AppError('category_not_empty', { cause: error }) : error
  }
}

/** Saves the order of the categories, or of the items of one category. */
export async function reorderMenu(client: LaffaClient, list: Enums['menu_list'], ids: string[]): Promise<void> {
  await send(client.rpc('reorder_menu', { p_list: list, p_ids: ids }))
}
