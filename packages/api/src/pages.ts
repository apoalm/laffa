import { send } from './client'

/** Orders and prescriptions in one list, the oldest first. What came at the same time stays as it is. */
export const oldest = <T extends { createdAt: string }>(lists: readonly (readonly T[])[]): T[] =>
  lists.flat().toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))

/** The same with the newest first. */
export const newest = <T extends { createdAt: string }>(lists: readonly (readonly T[])[], limit?: number): T[] =>
  lists.flat().toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, limit)

/** Supabase answers with at most this many rows, without a word about the rest. */
export const PAGE_LIMIT = 1000

type Page<Row> = PromiseLike<{ data: Row[] | null; error: unknown; status?: number }>

/** Reads a list to its end. The request has to have an order that never changes between two pages. */
export async function sendAll<Row>(page: (from: number, to: number) => Page<Row>): Promise<Row[]> {
  const rows: Row[] = []
  for (;;) {
    const { data } = await send(page(rows.length, rows.length + PAGE_LIMIT - 1))
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_LIMIT) return rows
  }
}

