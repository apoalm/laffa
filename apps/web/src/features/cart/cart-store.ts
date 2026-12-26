import { addLines, amountOf, type Cart, type CartLine, cartSchema, type CartStore, setAmount, setNote } from '@laffa/shared'
import { create } from 'zustand'

// The cart belongs to this device, and all its tabs share it. The server renders for everybody at once, so
// nothing here may run there: the first picture has no cart, and it is read right after.

const KEY = 'laffa-cart'
const VERSION = 1

type State = {
  cart: Cart
  /** False until the cart was read, so that nobody is told that theirs is empty. */
  isReady: boolean
  /** What waits for an answer, because the cart is from another store: an item, or all of an old order. */
  waiting: { store: CartStore; lines: readonly CartLine[]; isOrder: boolean } | null
}

const useCartStore = create<State>(() => ({ cart: null, isReady: false, waiting: null }))

/** Some browsers refuse to store anything. Then the cart lasts until the page is closed. */
let isInMemory = false

function read(): Cart {
  const { cart } = useCartStore.getState()
  if (isInMemory) return cart
  try {
    const text = localStorage.getItem(KEY)
    if (text === null) return null
    const saved = JSON.parse(text) as { version?: unknown; cart?: unknown } | null
    const parsed = saved?.version === VERSION ? cartSchema.safeParse(saved.cart) : null
    return parsed?.success ? parsed.data : null
  } catch (error) {
    // What is stored makes no sense, or nothing can be stored.
    if (error instanceof SyntaxError) return null
    isInMemory = true
    return cart
  }
}

function write(cart: Cart) {
  useCartStore.setState({ cart })
  if (isInMemory) return
  try {
    if (cart) localStorage.setItem(KEY, JSON.stringify({ version: VERSION, cart }))
    else localStorage.removeItem(KEY)
  } catch {
    isInMemory = true
  }
}

const refresh = () => useCartStore.setState({ cart: read(), isReady: true })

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

/** A random id. crypto.randomUUID is missing on a page without https, such as a phone that opens a dev server. */
function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  const hex = [...bytes].map((byte, index) => {
    const value = index === 6 ? (byte & 0x0f) | 0x40 : index === 8 ? (byte & 0x3f) | 0x80 : byte
    return value.toString(16).padStart(2, '0')
  })
  return [hex.slice(0, 4), hex.slice(4, 6), hex.slice(6, 8), hex.slice(8, 10), hex.slice(10)].map((part) => part.join('')).join('-')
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
  setNote: (note: string) => write(setNote(read(), note, newId)),
  clear: () => write(null),
  /** After its order. What came in while it was sent stays. */
  takeOut(sent: NonNullable<Cart>) {
    const cart = read()
    if (cart?.requestId === sent.requestId) return write(null)
    if (cart?.storeId !== sent.storeId) return
    let rest: Cart = cart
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

export const useCart = () => ({ cart: useCartStore((state) => state.cart), isReady: useCartStore((state) => state.isReady) })
export const useWaitingItem = () => useCartStore((state) => state.waiting)
