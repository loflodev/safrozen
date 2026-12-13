import { useEffect, type RefObject } from 'react'
import { initSwipeDots } from './swipeDots'

// A `.swipe-row` list's dots on phones (swipeDots.ts).
export function useSwipeDots(ref: RefObject<HTMLElement | null>) {
  useEffect(() => (ref.current ? initSwipeDots(ref.current) : undefined), [ref])
}
