import type { Product } from '@laffa/api'
import { priceText, type productSchema } from '@laffa/shared'
import type { z } from 'zod'

export type ItemFields = z.input<typeof productSchema>
export type GroupFields = ItemFields['groups'][number]

export const newOption = (): GroupFields['options'][number] => ({ name: '', nameEn: '', price: '0', isAvailable: true })
export const newGroup = (): GroupFields => ({ name: '', nameEn: '', isRequired: true, max: '1', options: [newOption()] })

export function valuesOf(product: Product | undefined, categoryId: string): ItemFields {
  if (!product) {
    return {
      imagePath: null, name: '', nameEn: '', description: '', categoryId, unit: 'piece', price: '', isAvailable: true, requiresPrescription: false,
      groups: [],
    }
  }
  return {
    imagePath: product.imagePath,
    name: product.name,
    nameEn: product.nameEn ?? '',
    description: product.description ?? '',
    categoryId: product.categoryId,
    unit: product.unit,
    price: priceText(product.priceCents),
    isAvailable: product.isAvailable,
    requiresPrescription: product.requiresPrescription,
    groups: product.groups.map((group) => ({
      id: group.id,
      name: group.name,
      nameEn: group.nameEn ?? '',
      isRequired: group.minSelect > 0,
      max: String(group.maxSelect),
      options: group.options.map((option) => ({
        id: option.id,
        name: option.name,
        nameEn: option.nameEn ?? '',
        price: priceText(option.priceCents),
        isAvailable: option.isAvailable,
      })),
    })),
  }
}

/** True if only what is changed outside of the form differs: whether the item is sold out, and its place in the list. */
export function hasSameForm(a: Product, b: Product): boolean {
  const form = (product: Product) => JSON.stringify({ ...valuesOf(product, ''), isAvailable: true })
  return form(a) === form(b)
}
