import { useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import { byId, COUPONS } from './catalog'
import { CartContext, cartReducer, computeTotals, type Cart, type CartState } from './cart'
import { phone } from './phone'
import { load, save } from './storage'

const KEY = 'legim:cart'

export default function CartProvider({ children }: { children: ReactNode }) {
  // A cart saved before combos has no line keys: a plain line's key is its product id.
  const [state, dispatch] = useReducer(cartReducer, undefined, () => {
    const saved = load<CartState>(KEY, { lines: [], coupon: null })
    return { ...saved, lines: saved.lines.map((l) => ({ ...l, key: l.key ?? l.id })) }
  })
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [notice, setNotice] = useState<Cart['notice']>(null)

  useEffect(() => save(KEY, state), [state])

  const cart = useMemo<Cart>(
    () => ({
      ...state,
      items: state.lines.flatMap((l) => {
        const product = byId(l.id)
        return product ? [{ ...l, product }] : []
      }),
      totals: (deliveryId) => computeTotals(state, deliveryId),
      add: (id, quantity = 1, mix) => {
        const item = byId(id)
        if (item?.showcase && !item.combo) return // sold only inside a combo
        dispatch({ type: 'add', id, quantity, mix })
        const name = byId(id)?.name
        // Phones confirm on the button or go on to the cart: the toast is desktop's.
        if (name && !phone()) setNotice({ text: `${name} ajouté au panier`, key: Date.now() })
      },
      setQuantity: (key, quantity) => dispatch({ type: 'set', key, quantity }),
      remove: (key) => dispatch({ type: 'remove', key }),
      applyCoupon: (code) => {
        const c = code.trim().toUpperCase()
        if (!COUPONS[c]) return false
        dispatch({ type: 'coupon', code: c })
        return true
      },
      removeCoupon: () => dispatch({ type: 'coupon', code: null }),
      clear: () => dispatch({ type: 'clear' }),
      drawerOpen,
      setDrawerOpen,
      notice,
      dismissNotice: () => setNotice(null),
    }),
    [state, drawerOpen, notice],
  )

  return <CartContext value={cart}>{children}</CartContext>
}
