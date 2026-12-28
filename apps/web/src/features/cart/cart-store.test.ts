// @vitest-environment jsdom
import type { CartLine } from '@laffa/shared'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const line = (productId: string, pieces = 1): CartLine => ({
  key: productId, productId, optionIds: [], pieces, name: productId, nameEn: null, optionNames: [], unitCents: 1000, beforeCents: null,
})
const shop = { id: 's1', name: 'Grills', nameEn: null, centerId: 7 }

/** Each tab runs its own copy of the module. */
async function openTab() {
  vi.resetModules()
  const { cartActions, currentCart, currentDiscount, followCart } = await import('./cart-store')
  const stop = followCart()
  return { ...cartActions, cart: currentCart, discount: currentDiscount, stop }
}
const saved = () => JSON.parse(localStorage.getItem('laffa-cart') ?? 'null') as { version: number; cart: unknown } | null

beforeEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('the cart on the device', () => {
  it('is there again after a reload', async () => {
    const first = await openTab()
    expect(first.cart()).toBeNull()
    expect(first.add(shop, line('kofta', 2))).toBe('added')
    expect(saved()).toMatchObject({ version: 1, cart: { storeId: 's1' } })
    const second = await openTab()
    expect(second.cart()?.lines).toMatchObject([{ productId: 'kofta', pieces: 2 }])
    // The first one also waits for everything that the module imports.
  }, 15_000)

  it('is the same in two tabs, also in one that slept', async () => {
    const [first, second] = [await openTab(), await openTab()]
    first.add(shop, line('kofta'))
    // The second tab heard nothing, and must not write its old cart over the new one.
    second.add(shop, line('cola'))
    expect((saved()?.cart as { lines: unknown[] }).lines).toHaveLength(2)
    window.dispatchEvent(new StorageEvent('storage', { key: 'laffa-cart' }))
    expect(first.cart()?.lines).toHaveLength(2)
  })

  it('is empty here when another tab ordered it', async () => {
    const [first, second] = [await openTab(), await openTab()]
    first.add(shop, line('kofta'))
    window.dispatchEvent(new StorageEvent('storage', { key: 'laffa-cart' }))
    expect(second.cart()).not.toBeNull()
    first.clear()
    window.dispatchEvent(new StorageEvent('storage', { key: 'laffa-cart' }))
    expect(second.cart()).toBeNull()
    second.setAmount('kofta', 3)
    expect(second.cart()).toBeNull()
  })

  it.each(['{oops', '{"version":1,"cart":{"lines":[]}}', '{"version":99,"cart":null}', '[]'])('starts empty with %s in the storage', async (text) => {
    localStorage.setItem('laffa-cart', text)
    const tab = await openTab()
    expect(tab.cart()).toBeNull()
    expect(tab.add(shop, line('kofta'))).toBe('added')
    expect(tab.cart()?.lines).toHaveLength(1)
  })

  it('works in memory where nothing can be stored', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    const tab = await openTab()
    tab.add(shop, line('kofta'))
    tab.add(shop, line('cola'))
    expect(tab.cart()?.lines).toHaveLength(2)
  })

  it('keeps what does not fit in the storage any more', async () => {
    const tab = await openTab()
    tab.add(shop, line('kofta'))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    tab.add(shop, line('cola'))
    tab.add(shop, line('juice'))
    expect(tab.cart()?.lines).toHaveLength(3)
  })

  it('asks before an old order takes the place of a cart from another store', async () => {
    const tab = await openTab()
    tab.add(shop, line('kofta'))
    const other = { ...shop, id: 's2' }
    expect(tab.addAll(other, [line('rice', 2), line('cola')])).toBe('other_store')
    expect(tab.cart()?.lines.map(({ productId }) => productId)).toEqual(['kofta'])
    expect(tab.startOver()).toEqual({ isOrder: true })
    expect(tab.cart()).toMatchObject({ storeId: 's2', lines: [{ productId: 'rice', pieces: 2 }, { productId: 'cola' }] })
  })

  it('is empty after its order, but for what came in meanwhile', async () => {
    const tab = await openTab()
    tab.add(shop, line('kofta', 2))
    const sent = tab.cart()!
    tab.takeOut(sent)
    expect(tab.cart()).toBeNull()

    tab.add(shop, line('kofta', 2))
    const second = tab.cart()!
    tab.add(shop, line('kofta', 1))
    tab.add(shop, line('cola'))
    tab.takeOut(second)
    expect(tab.cart()?.lines.map(({ productId, pieces }) => [productId, pieces])).toEqual([['kofta', 1], ['cola', 1]])

    tab.clear()
    tab.add({ ...shop, id: 's2' }, line('kofta'))
    tab.takeOut(second)
    expect(tab.cart()?.lines).toHaveLength(1)
  })

  it('takes back what was added, and nothing else', async () => {
    const tab = await openTab()
    tab.add(shop, line('kofta', 2))
    tab.add(shop, line('cola'))
    tab.takeBack('kofta', 1)
    expect(tab.cart()?.lines.map(({ pieces }) => pieces)).toEqual([1, 1])
    tab.takeBack('kofta', 1)
    expect(tab.cart()?.lines.map(({ productId }) => productId)).toEqual(['cola'])
  })
})

describe('the photo of a prescription', () => {
  const PHOTO = 'prescription/1.webp'

  it('is there again after a reload, and makes another order', async () => {
    const tab = await openTab()
    tab.setPrescription(PHOTO)
    expect(tab.cart()).toBeNull()
    tab.add(shop, line('pills'))
    const before = tab.cart()?.requestId
    tab.setPrescription(PHOTO)
    expect(tab.cart()?.requestId).not.toBe(before)
    expect((await openTab()).cart()?.prescriptionPath).toBe(PHOTO)
  })

  it('never stays for the next one at this device, but the items do', async () => {
    const tab = await openTab()
    tab.belongTo('user-1')
    tab.add(shop, line('pills'))
    for (const next of [null, 'user-2']) {
      tab.setPrescription(PHOTO)
      tab.belongTo(next)
      expect(tab.cart()).toMatchObject({ prescriptionPath: null, lines: [{ productId: 'pills' }] })
    }
  })

  it('takes the note along, which may say what somebody has', async () => {
    const tab = await openTab()
    // A guest who signs in goes on with their own cart.
    tab.belongTo(null)
    tab.add(shop, line('pills'))
    tab.setNote('للأطفال')
    tab.belongTo('user-1')
    expect(tab.cart()?.note).toBe('للأطفال')
    tab.belongTo(null)
    expect(tab.cart()).toMatchObject({ note: '', lines: [{ productId: 'pills' }] })
  })

  it('stays while the same person goes on', async () => {
    const tab = await openTab()
    tab.belongTo('user-1')
    tab.add(shop, line('pills'))
    tab.setPrescription(PHOTO)
    tab.belongTo('user-1')
    tab.add(shop, line('cola'))
    expect(tab.cart()?.prescriptionPath).toBe(PHOTO)
  })

  it('goes with its order, also when something came in meanwhile', async () => {
    const tab = await openTab()
    tab.add(shop, line('pills'))
    tab.setPrescription(PHOTO)
    const sent = tab.cart()!
    tab.add(shop, line('cola'))
    tab.takeOut(sent)
    expect(tab.cart()).toMatchObject({ prescriptionPath: null, lines: [{ productId: 'cola' }] })
  })
})

describe('the coupon and the wallet', () => {
  const NONE = { couponCode: null, usesWallet: false }

  it('are there again after a reload, also without a cart', async () => {
    const first = await openTab()
    expect(first.discount()).toEqual(NONE)
    first.setCoupon('LAFFA20')
    first.setUsesWallet(true)
    const second = await openTab()
    expect(second.discount()).toEqual({ couponCode: 'LAFFA20', usesWallet: true })
    expect(second.cart()).toBeNull()
    second.add(shop, line('kofta'))
    second.setAmount('kofta', 0)
    expect(second.discount().couponCode).toBe('LAFFA20')
  })

  it('make another order of the same cart', async () => {
    const tab = await openTab()
    tab.add(shop, line('kofta'))
    const ids = [tab.cart()?.requestId]
    tab.setCoupon('LAFFA20')
    ids.push(tab.cart()?.requestId)
    tab.setUsesWallet(true)
    ids.push(tab.cart()?.requestId)
    tab.setCoupon(null)
    ids.push(tab.cart()?.requestId)
    expect(new Set(ids).size).toBe(4)
    expect(tab.cart()?.lines).toHaveLength(1)
  })

  it('are not in a cart that an older version of the site saved', async () => {
    const first = await openTab()
    first.add(shop, line('kofta'))
    localStorage.setItem('laffa-cart', JSON.stringify({ version: 1, cart: first.cart() }))
    const second = await openTab()
    expect(second.cart()?.lines).toHaveLength(1)
    expect(second.discount()).toEqual(NONE)
  })

  it('are used up by the order', async () => {
    const tab = await openTab()
    tab.add(shop, line('kofta'))
    tab.setCoupon('LAFFA20')
    tab.setUsesWallet(true)
    tab.takeOut(tab.cart()!)
    expect(tab.discount()).toEqual(NONE)
    expect(saved()).toBeNull()
  })

  it('leave with their owner, and come along when a guest signs in', async () => {
    const guest = await openTab()
    guest.belongTo(null)
    guest.add(shop, line('kofta'))
    guest.setCoupon('LAFFA20')
    // The page is loaded again on the way.
    const tab = await openTab()
    tab.belongTo('user-1')
    expect(tab.discount().couponCode).toBe('LAFFA20')
    tab.setUsesWallet(true)
    const later = await openTab()
    later.belongTo('user-1')
    expect(later.discount()).toEqual({ couponCode: 'LAFFA20', usesWallet: true })
    later.belongTo(null)
    expect(later.discount()).toEqual(NONE)
    expect(later.cart()?.lines).toHaveLength(1)
    later.setCoupon('OTHER')
    later.belongTo('user-2')
    expect(later.discount().couponCode).toBe('OTHER')
    later.belongTo('user-3')
    expect(later.discount()).toEqual(NONE)
  })
})
