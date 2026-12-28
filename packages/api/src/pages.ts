import { send } from './client'

type Listed = { id: string; createdAt: string }

/** A prescription may become an order between two answers, under the same id. The orders come first, and what is there already counts. */
function once<T extends Listed>(lists: readonly (readonly T[])[]): T[] {
  const byId = new Map<string, T>()
  for (const row of lists.flat()) if (!byId.has(row.id)) byId.set(row.id, row)
  return [...byId.values()]
}

/** Orders, and then prescriptions, in one list, the oldest first. What came at the same time stays as it is. */
export const oldest = <T extends Listed>(lists: readonly (readonly T[])[]): T[] =>
  once(lists).toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))

/** The same with the newest first. */
export const newest = <T extends Listed>(lists: readonly (readonly T[])[], limit?: number): T[] =>
  once(lists).toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, limit)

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

