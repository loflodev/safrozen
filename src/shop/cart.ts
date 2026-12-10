import { createContext, useContext } from 'react'
import { byId, COUPONS, DELIVERY, type CatalogItem } from './catalog'
import { demand, left, lineKey, type Mix } from './combo'

// Cart state, shaped like WooCommerce's (line items keyed by product, and for a
// combo by its mix too; a coupon code, totals in cents) so it can move to the Store API later.
export type CartLine = { key: string; id: string; quantity: number; mix?: Mix }
export type CartState = { lines: CartLine[]; coupon: string | null }

export type CartTotals = {
  count: number
  subtotal: number
  discount: number
  delivery: number
  total: number
}

export type Cart = CartState & {
  items: (CartLine & { product: CatalogItem })[]
  totals: (deliveryId?: string) => CartTotals
  /** A combo passes its mix; the same mix again adds to its line. */
  add: (id: string, quantity?: number, mix?: Mix) => void
  setQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  applyCoupon: (code: string) => boolean
  removeCoupon: () => void
  clear: () => void
  drawerOpen: boolean
  setDrawerOpen: (open: boolean) => void
  // Last "added to cart" message, for the toast; `key` changes on every add.
  notice: { text: string; key: number } | null
  dismissNotice: () => void
}

export const MAX_QTY = 20

export type CartAction =
  | { type: 'add'; id: string; quantity: number; mix?: Mix }
  | { type: 'set'; key: string; quantity: number }
  | { type: 'remove'; key: string }
  | { type: 'coupon'; code: string | null }
  | { type: 'clear' }

// A line can hold what its flavours have left after the other lines (a combo: its mix × quantity).
function clampQty(lines: CartLine[], key: string, id: string, mix: Mix | undefined, q: number) {
  const d = demand(lines, key)
  const room = mix
    ? Math.min(...Object.entries(mix).map(([f, n]) => Math.floor(left(f, d) / n)))
    : left(id, d)
  return Math.max(0, Math.min(q, MAX_QTY, room))
}

/** The most a line can hold (its stepper's max): MAX_QTY, within what its flavours have left. */
export const lineMax = (lines: CartLine[], line: CartLine) => clampQty(lines, line.key, line.id, line.mix, MAX_QTY)

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'add': {
      // A showcase item is sold only inside a combo.
      const item = byId(action.id)
      if (item?.showcase && !item.combo) return state
      const key = lineKey(action.id, action.mix)
      const line = state.lines.find((l) => l.key === key)
      const quantity = clampQty(state.lines, key, action.id, action.mix, (line?.quantity ?? 0) + action.quantity)
      if (quantity === 0) return state
      return line
        ? { ...state, lines: state.lines.map((l) => (l.key === key ? { ...l, quantity } : l)) }
        : { ...state, lines: [...state.lines, { key, id: action.id, quantity, ...(action.mix ? { mix: action.mix } : {}) }] }
    }
    case 'set': {
      const line = state.lines.find((l) => l.key === action.key)
      if (!line) return state
      const quantity = clampQty(state.lines, line.key, line.id, line.mix, action.quantity)
      return quantity === 0
        ? { ...state, lines: state.lines.filter((l) => l.key !== action.key) }
        : { ...state, lines: state.lines.map((l) => (l.key === action.key ? { ...l, quantity } : l)) }
    }
    case 'remove':
      return { ...state, lines: state.lines.filter((l) => l.key !== action.key) }
    case 'coupon':
      return { ...state, coupon: action.code }
    case 'clear':
      return { lines: [], coupon: null }
  }
}

export function computeTotals(state: CartState, deliveryId?: string): CartTotals {
  let count = 0
  let subtotal = 0
  for (const l of state.lines) {
    const p = byId(l.id)
    if (!p) continue
    count += l.quantity
    subtotal += p.price * l.quantity
  }
  const coupon = state.coupon ? COUPONS[state.coupon] : undefined
  const discount = coupon ? Math.round((subtotal * coupon.percent) / 100) : 0
  const method = DELIVERY.find((d) => d.id === deliveryId)
  const delivery = !method || (method.freeFrom !== undefined && subtotal - discount >= method.freeFrom) ? 0 : method.price
  return { count, subtotal, discount, delivery, total: subtotal - discount + delivery }
}

export const CartContext = createContext<Cart | null>(null)

export function useCart() {
  const cart = useContext(CartContext)
  if (!cart) throw new Error('useCart outside CartProvider')
  return cart
}
