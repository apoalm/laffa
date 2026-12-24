import type { Database } from './database.types'

export type MediaKind = Database['public']['Enums']['media_kind']

/** The link of a public image. The database stores the path only, so the host can change. */
export const publicImageUrl = (host: string, path: string) => `https://${host}/${path}`
