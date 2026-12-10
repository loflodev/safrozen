/*
 * The phones' buy bar (css/buy-bar.css): the product page, the cart and the
 * checkout share it. While the visitor types it steps away: a text field has
 * focus, or the visual viewport shrank (the keyboard, also for fields inside
 * an iframe such as Square's card form, whose focus the page can't see).
 */

const TEXT = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="hidden"]), textarea, select'
const KEYBOARD = 0.75 // the visual viewport under 75% of the window: a keyboard is open

export function initBuyBar(bar: HTMLElement) {
  let focused = false
  let pressed = false
  const update = () => {
    // Pressing a button straight after typing blurs the field first: the bar must not slide
    // back in under the finger before the press ends, or the release lands on the bar and the
    // button's click is lost (it happened to "Appliquer" under the coupon field). It waits.
    if (pressed) return
    const vv = window.visualViewport
    const keyboard = !!vv && vv.height < window.innerHeight * KEYBOARD
    bar.toggleAttribute('data-typing', focused || keyboard)
  }
  document.addEventListener('pointerdown', () => (pressed = true), true)
  const release = () => {
    if (!pressed) return
    pressed = false
    window.setTimeout(update, 0) // after the click
  }
  document.addEventListener('pointerup', release, true)
  document.addEventListener('pointercancel', release, true)
  document.addEventListener('focusin', (e) => {
    focused = (e.target as Element).matches?.(TEXT) ?? false
    update()
  })
  document.addEventListener('focusout', () => {
    focused = false
    // The next field's focusin follows at once: wait for it, so the bar doesn't flash between fields.
    window.setTimeout(update, 0)
  })
  window.visualViewport?.addEventListener('resize', update)
}

/** Writes a price into the bar (the checkout copies its summary's total after each refresh). */
export function setBarPrice(bar: HTMLElement, html: string) {
  const price = bar.querySelector('.buy-bar__price')
  if (price && html) price.innerHTML = html
}
