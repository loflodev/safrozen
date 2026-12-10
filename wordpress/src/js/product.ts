import '../css/product.css'
import { setBusy } from './busy'
import { initBuyBar } from './buyBar'
import type { CartEvent } from './cart'
import { initStepper } from './stepper'

// Product page (Product.tsx): the quantity stepper, the phones' buy bar (always
// there; it's the add button, and on phones adding opens the cart, js/cart.ts)
// and the "n dans votre panier" line.
// Adding goes through js/cart.ts (form[data-add-form]).

const money = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD' })

const form = document.querySelector<HTMLFormElement>('form[data-add-form]')
const bar = document.querySelector<HTMLElement>('[data-buy-bar="product"]')
const barPrice = bar?.querySelector<HTMLElement>('.price')
const unit = Number(barPrice?.dataset.unit)

// The quantity stepper of a normal product (a combo's steppers are its flavours, wired below).
const stepper = form?.dataset.combo ? null : form?.querySelector<HTMLElement>('.stepper')
if (stepper) {
  initStepper(stepper, (n) => {
    if (barPrice && unit) barPrice.textContent = money.format(unit * n)
  })
}

// Phones: the buy bar is the add button (it submits this form); the in-page one steps aside.
if (form && bar) {
  initBuyBar(bar)
  form.dataset.bar = ''
  // Coming back after an add (Back, or the page restored from the browser's cache): the bar's
  // price follows the quantity actually in the field, and the button isn't left busy.
  const input = form.querySelector<HTMLInputElement>('[name="quantity"]')
  const sync = () => {
    if (barPrice && unit && input) barPrice.textContent = money.format(unit * Math.max(1, Number(input.value) || 1))
    const button = bar.querySelector<HTMLButtonElement>('.buy-bar__action')
    if (button?.hasAttribute('data-loading')) setBusy(button, false)
  }
  sync()
  window.addEventListener('pageshow', sync)
}

// The cart now holds n of this product.
const line = document.querySelector<HTMLElement>('.product__in-cart')
const id = Number(form?.dataset.addForm)
document.addEventListener('safrozen:cart', (e) => {
  if (!line || !id) return
  const n = (e as CartEvent).detail.cart.items.filter((i) => i.id === id).reduce((sum, i) => sum + i.quantity, 0)
  line.hidden = n === 0
  const label = line.querySelector('[data-in-cart-label]')
  if (label) label.textContent = `${n} dans votre panier`
})

/*
 * A combo's picker (template-parts/product/combo-picker.php): one stepper per flavour.
 * The count follows, "+" stops once the boxes add up to the size (or at the flavour's
 * own limit), and "Ajouter au panier" (in the page and in the bar) only works once the
 * mix is complete: until then the bar says what's missing.
 */
const comboForm = form?.dataset.combo ? form : null
if (comboForm) {
  const size = Number(comboForm.dataset.combo)
  const minKinds = Number(comboForm.dataset.minKinds) || 1
  const rows = [...comboForm.querySelectorAll<HTMLElement>('.combo__row')]
  const count = comboForm.querySelector<HTMLElement>('[data-combo-count]')
  const buttons = [comboForm.querySelector<HTMLButtonElement>('[type="submit"]'), bar?.querySelector<HTMLButtonElement>('.buy-bar__action')]
  const hint = bar?.querySelector<HTMLElement>('[data-bar-hint]')
  const value = (row: HTMLElement) => Math.max(0, Number(row.querySelector<HTMLInputElement>('.stepper__input')?.value) || 0)

  const update = () => {
    const total = rows.reduce((sum, row) => sum + value(row), 0)
    const kinds = rows.filter((row) => value(row) > 0).length
    if (count) count.textContent = String(total)
    rows.forEach((row) => {
      const input = row.querySelector<HTMLInputElement>('.stepper__input')!
      const [minus, plus] = [...row.querySelectorAll<HTMLButtonElement>('[data-step]')]
      const n = value(row)
      if (minus) minus.disabled = n <= 0
      if (plus) plus.disabled = n >= Number(input.max) || total >= size
    })
    const missing = size - total
    const ready = missing === 0 && kinds >= minKinds
    buttons.forEach((b) => (ready ? b?.removeAttribute('aria-disabled') : b?.setAttribute('aria-disabled', 'true')))
    comboForm.toggleAttribute('data-combo-ready', ready)
    if (hint && bar) {
      hint.hidden = ready
      bar.querySelector<HTMLElement>('.buy-bar__action')!.hidden = !ready
      hint.textContent =
        missing > 0 ? `Encore ${missing} boîte${missing > 1 ? 's' : ''} à choisir` : kinds < minKinds ? `Choisissez au moins ${minKinds} saveurs` : ''
    }
  }

  rows.forEach((row) => {
    const stepper = row.querySelector<HTMLElement>('.stepper')
    const input = row.querySelector<HTMLInputElement>('.stepper__input')
    if (!stepper || !input) return
    initStepper(stepper, update)
    // A typed number stays within the flavour's limit and the boxes still to choose.
    input.addEventListener('change', () => {
      const others = rows.reduce((sum, r) => sum + (r === row ? 0 : value(r)), 0)
      input.value = String(Math.max(0, Math.min(Number(input.value) || 0, Number(input.max), size - others)))
      update()
    })
  })
  update()
  window.addEventListener('pageshow', update)
}
