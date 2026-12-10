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

const stepper = form?.querySelector<HTMLElement>('.stepper')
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
