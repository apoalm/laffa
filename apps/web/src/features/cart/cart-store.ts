import { addLines, amountOf, type Cart, type CartLine, cartSchema, type CartStore, setAmount, setNote, setPrescription } from '@laffa/shared'
import { newId } from '@laffa/web-core/lib/new-id'
import { create } from 'zustand'
import { z } from 'zod'

// The cart belongs to this device, and all its tabs share it. The server renders for everybody at once, so
// nothing here may run there: the first picture has no cart, and it is read right after.

const KEY = 'laffa-cart'
const VERSION = 1

/** What the customer wants Laffa to take off. It stays without a cart: a banner gives a coupon before there is one. */
type Discount = { couponCode: string | null; usesWallet: boolean }
const NONE: Discount = { couponCode: null, usesWallet: false }

type Saved = {
  cart: Cart
  discount: Discount
  /** Whose coupon and whose prescription it is. Null for a guest, who takes it along when they sign in. */
  owner: string | null
}

// Older versions of the site saved a cart alone.
const discountSchema = z.object({ couponCode: z.string().nullable(), usesWallet: z.boolean() })

type State = Saved & {
  /** False until the cart was read, so that nobody is told that theirs is empty. */
  isReady: boolean
  /** What waits for an answer, because the cart is from another store: an item, or all of an old order. */
  waiting: { store: CartStore; lines: readonly CartLine[]; isOrder: boolean } | null
}

const useCartStore = create<State>(() => ({ cart: null, discount: NONE, owner: null, isReady: false, waiting: null }))

/** Some browsers refuse to store anything. Then the cart lasts until the page is closed. */
let isInMemory = false

function readAll(): Saved {
  const { cart, discount, owner } = useCartStore.getState()
  const nothing: Saved = { cart: null, discount: NONE, owner }
  if (isInMemory) return { cart, discount, owner }
  try {
    const text = localStorage.getItem(KEY)
    if (text === null) return nothing
    const saved = JSON.parse(text) as { version?: unknown; cart?: unknown; discount?: unknown; owner?: unknown } | null
    if (saved?.version !== VERSION) return nothing
    return {
      cart: cartSchema.safeParse(saved.cart).data ?? null,
      discount: discountSchema.safeParse(saved.discount).data ?? NONE,
      owner: typeof saved.owner === 'string' ? saved.owner : null,
    }
  } catch (error) {
    // What is stored makes no sense, or nothing can be stored.
    if (error instanceof SyntaxError) return nothing
    isInMemory = true
    return { cart, discount, owner }
  }
}
const read = () => readAll().cart

function writeAll(next: Saved) {
  useCartStore.setState(next)
  if (isInMemory) return
  try {
    if (next.cart || next.discount.couponCode !== null || next.discount.usesWallet) {
      localStorage.setItem(KEY, JSON.stringify({ version: VERSION, ...next }))
    } else localStorage.removeItem(KEY)
  } catch {
    isInMemory = true
  }
}
const write = (cart: Cart) => writeAll({ ...readAll(), cart })

/** The same cart with another price is another order. */
function change(discount: Partial<Discount>) {
  const saved = readAll()
  writeAll({ ...saved, cart: saved.cart && { ...saved.cart, requestId: newId() }, discount: { ...saved.discount, ...discount } })
}

const refresh = () => useCartStore.setState({ ...readAll(), isReady: true })

/** Reads the cart, and keeps up with the other tabs. Returns what ends it. */
export function followCart(): () => void {
  // Null if everything was cleared.
  const onStorage = ({ key }: StorageEvent) => (key === KEY || key === null) && refresh()
  // A page that comes back from the history slept meanwhile.
  const onShow = ({ persisted }: PageTransitionEvent) => persisted && refresh()
  refresh()
  window.addEventListener('storage', onStorage)
  window.addEventListener('pageshow', onShow)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('pageshow', onShow)
  }
}

/** "other_store" leaves the cart alone, and asks. */
function put(store: CartStore, lines: readonly CartLine[], isOrder: boolean): 'added' | 'other_store' | 'full' {
  const next = addLines(read(), store, lines, newId)
  if (typeof next === 'string') {
    if (next === 'other_store') useCartStore.setState({ cart: read(), waiting: { store, lines, isOrder } })
    return next
  }
  write(next)
  return 'added'
}

// Each of them starts from what is stored: this tab may have slept while another one ordered the cart.
export const cartActions = {
  add: (store: CartStore, line: CartLine) => put(store, [line], false),
  addAll: (store: CartStore, lines: readonly CartLine[]) => put(store, lines, true),
  /** The answer to the question about the other store. It says what took the place of the cart. */
  startOver(): { isOrder: boolean } {
    const { waiting } = useCartStore.getState()
    useCartStore.setState({ waiting: null })
    if (!waiting) return { isOrder: false }
    const next = addLines(null, waiting.store, waiting.lines, newId)
    if (typeof next !== 'string') write(next)
    return { isOrder: waiting.isOrder }
  },
  keepCart: () => useCartStore.setState({ waiting: null }),
  setAmount: (key: string, amount: number) => write(setAmount(read(), key, amount, newId)),
  remove: (key: string) => write(setAmount(read(), key, 0, newId)),
  /** Undoes one addition, whatever happened to the cart since. */
  takeBack(key: string, amount: number) {
    const cart = read()
    const line = cart?.lines.find((one) => one.key === key)
    if (line) write(setAmount(cart, key, amountOf(line) - amount, newId))
  },
  setCoupon: (couponCode: string | null) => change({ couponCode }),
  setUsesWallet: (usesWallet: boolean) => change({ usesWallet }),
  /** Says who is here now. What somebody else left behind is gone. */
  belongTo(userId: string | null) {
    const saved = readAll()
    if (saved.owner === userId) return
    // The items may stay, but a prescription says what somebody has, and so may a note. A guest takes theirs along.
    const cart = saved.cart && { ...saved.cart, prescriptionPath: null, note: saved.owner === null ? saved.cart.note : '' }
    writeAll({ cart, owner: userId, discount: saved.owner === null ? saved.discount : NONE })
  },
  setNote: (note: string) => write(setNote(read(), note, newId)),
  setPrescription: (path: string | null) => write(setPrescription(read(), path, newId)),
  clear: () => write(null),
  /** After its order. What came in while it was sent stays. */
  takeOut(sent: NonNullable<Cart>) {
    writeAll({ ...readAll(), discount: NONE })
    const cart = read()
    if (cart?.requestId === sent.requestId) return write(null)
    if (cart?.storeId !== sent.storeId) return
    // The next order needs its own.
    let rest: Cart = { ...cart, prescriptionPath: null }
    for (const line of sent.lines) {
      const left = rest?.lines.find(({ key }) => key === line.key)
      if (left) rest = setAmount(rest, line.key, amountOf(left) - amountOf(line), newId)
    }
    write(rest)
  },
  /** The same cart as another order: the database takes each number once. */
  renew(old: NonNullable<Cart>): NonNullable<Cart> {
    const next = { ...old, requestId: newId() }
    if (read()?.requestId === old.requestId) write(next)
    return next
  },
}

export const currentCart = () => useCartStore.getState().cart
export const currentDiscount = () => useCartStore.getState().discount

export const useCart = () => ({ cart: useCartStore((state) => state.cart), isReady: useCartStore((state) => state.isReady) })
export const useDiscount = () => useCartStore((state) => state.discount)
export const useWaitingItem = () => useCartStore((state) => state.waiting)
