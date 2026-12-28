import { describe, expect, it } from 'vitest'

import { newest, oldest } from './pages'

const at = (minute: number) => `2026-12-24T10:${String(minute).padStart(2, '0')}:00Z`
const order = (id: string, minute: number) => ({ kind: 'order', id, createdAt: at(minute) })
const prescription = (id: string, minute: number) => ({ kind: 'prescription', id, createdAt: at(minute) })
const names = (rows: readonly { kind: string; id: string }[]) => rows.map(({ kind, id }) => `${kind} ${id}`)

describe('orders and prescriptions in one list', () => {
  it('are sorted by their time', () => {
    const lists = [[order('a', 1), order('b', 5)], [prescription('c', 3)]]
    expect(names(oldest(lists))).toEqual(['order a', 'prescription c', 'order b'])
    expect(names(newest(lists))).toEqual(['order b', 'prescription c', 'order a'])
    expect(names(newest(lists, 2))).toEqual(['order b', 'prescription c'])
  })

  it('have one row for a prescription that became an order between the two answers', () => {
    // The order began later than the prescription did.
    const lists = [[order('a', 9), order('b', 5)], [prescription('a', 1), prescription('c', 3)]]
    expect(names(oldest(lists))).toEqual(['prescription c', 'order b', 'order a'])
    expect(names(newest(lists, 3))).toEqual(['order a', 'order b', 'prescription c'])
  })
})
