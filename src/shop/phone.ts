import { useEffect, useRef, useState } from 'react'

// Phones (under 900px) add without a toast (§18): the product page goes on to
// the cart, a quick add confirms on its own button (WordPress: js/cart.ts).
export const phone = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 899px)').matches

const ADDED_MS = 1500

/** A quick add's "Ajouté" moment on its button: `added` is true for 1.5s after `flash()`. */
export function useAdded() {
  const [added, setAdded] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const flash = () => {
    setAdded(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAdded(false), ADDED_MS)
  }
  return { added, flash }
}
