import type { Named } from '@laffa/shared'

type NameRow = { name_ar: string; name_en: string }

export const toNames = (row: NameRow): Named => ({ nameAr: row.name_ar, nameEn: row.name_en })
export const toNameRow = (names: Named): NameRow => ({ name_ar: names.nameAr, name_en: names.nameEn })

/** Something with a number and both names, which is all that a list or a label needs. */
export type Choice = Named & { id: number }
export const toChoice = (row: NameRow & { id: number }): Choice => ({ id: row.id, ...toNames(row) })
/** The columns of a choice. */
export const CHOICE = 'id, name_ar, name_en'
