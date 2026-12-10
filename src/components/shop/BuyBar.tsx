import { useEffect, useState, type ReactNode } from 'react'
import './BuyBar.css'

const TEXT = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="hidden"]), textarea, select'
const KEYBOARD = 0.75 // the visual viewport under 75% of the window: a keyboard is open

// True while the visitor types: a text field has focus, or the keyboard shrank
// the visual viewport (as WordPress's buyBar.ts).
function useTyping() {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    let focused = false
    let pressed = false
    let timer = 0
    const update = () => {
      // Not under a finger mid-press: a button pressed straight after typing would lose its click.
      if (pressed) return
      const vv = window.visualViewport
      setTyping(focused || (!!vv && vv.height < window.innerHeight * KEYBOARD))
    }
    const onIn = (e: FocusEvent) => {
      focused = (e.target as Element).matches?.(TEXT) ?? false
      update()
    }
    // The next field's focusin follows at once: wait for it, so the bar doesn't flash between fields.
    const onOut = () => {
      focused = false
      timer = window.setTimeout(update, 0)
    }
    const onDown = () => (pressed = true)
    const onUp = () => {
      if (!pressed) return
      pressed = false
      timer = window.setTimeout(update, 0) // after the click
    }
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('pointerup', onUp, true)
    document.addEventListener('pointercancel', onUp, true)
    window.visualViewport?.addEventListener('resize', update)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('pointerup', onUp, true)
      document.removeEventListener('pointercancel', onUp, true)
      window.visualViewport?.removeEventListener('resize', update)
    }
  }, [])
  return typing
}

// The phones' buy bar (§16): the price on the left and the next action on the
// right, on the product page, the cart and the checkout. It steps away while
// the visitor types; `show={false}` keeps it out (the product page, until its
// own add button has scrolled away, where `repeats` keeps it from screen readers).
export default function BuyBar({
  label,
  price,
  action,
  hint,
  show = true,
  repeats = false,
}: {
  label: ReactNode
  price: ReactNode
  action?: ReactNode
  /** Shown instead of the action while it isn't available yet. */
  hint?: string
  show?: boolean
  /** The bar repeats a button already on the page: hidden from screen readers. */
  repeats?: boolean
}) {
  const typing = useTyping()
  return (
    <div
      className="buy-bar"
      data-show={show}
      data-typing={typing || undefined}
      role={repeats ? undefined : 'region'}
      aria-label={repeats ? undefined : 'Total et prochaine étape'}
      aria-hidden={repeats ? !show : undefined}
    >
      <span className="buy-bar__text">
        <span className="buy-bar__label">{label}</span>
        <span className="price buy-bar__price">{price}</span>
      </span>
      {action ?? (hint && <p className="buy-bar__hint">{hint}</p>)}
    </div>
  )
}
