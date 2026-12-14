/*
 * Checkout step 1 as a conversation (CLAUDE.md §18): one question at a time.
 * The blocks are, in order, the name, how to reach the customer, the billing
 * address and "Livrer à cette adresse ?". An answered block folds into a card
 * (recap.ts) with "Modifier"; the next one opens; blocks further on wait,
 * hidden. The step's own "Continuer" shows once every block is answered.
 * A returning customer's known answers start folded.
 */

import { check, validate, type Control } from './form'
import { ICONS } from './icons'
import { recapCard } from './recap'

type Lookup = { readonly mode: string; edit(): void }
type Card = ReturnType<typeof recapCard>

// A block folding into its card, or opening again, morphs in place (checkout/address.css); without view
// transitions it switches in one frame.
const morph = (change: () => void) => (document.startViewTransition ? void document.startViewTransition(change) : change())

export function initCheckoutFlow(
  root: HTMLElement,
  {
    form,
    lookups,
    onUpdate,
    onAnswer,
  }: {
    form: HTMLFormElement
    lookups: Map<string, Lookup>
    onUpdate?: () => void
    /** A name or contact block was answered (the checkout saves the form to the session). */
    onAnswer?: () => void
  },
) {
  const blocks = [...root.querySelectorAll<HTMLElement>('[data-block]')]
  const kind = (b: HTMLElement) => b.dataset.block ?? ''
  const simple = (b: HTMLElement) => !!b.querySelector('[data-block-edit]')
  const controls = (b: HTMLElement) => [...b.querySelectorAll<Control>('[data-block-edit] [data-rule]')]
  const valueOf = (id: string) => form.querySelector<HTMLInputElement>(`#${id}`)?.value.trim() ?? ''
  const firstName = () => valueOf('billing_first_name')

  // A name or contact block counts once it was confirmed (its button) with valid fields.
  const confirmed = new Set<HTMLElement>()
  const cards = new Map<HTMLElement, Card>()

  const done = (b: HTMLElement): boolean => {
    if (simple(b)) return confirmed.has(b)
    if (kind(b) === 'billing') return lookups.get('billing')?.mode === 'card'
    if (kind(b) === 'delivery') {
      const choice = b.querySelector<HTMLInputElement>('[data-same-choice]:checked')
      return !!choice && (choice.value === '1' || lookups.get('shipping')?.mode === 'card')
    }
    return true
  }

  // The card of each name or contact block, and its Continuer button.
  for (const b of blocks.filter(simple)) {
    const contact = kind(b) === 'contact'
    const card = recapCard({
      icon: contact ? ICONS.mail : ICONS.user,
      label: contact ? 'Pour vous joindre' : 'Commande au nom de',
      what: contact ? 'le courriel et le téléphone' : 'le nom',
      onEdit: () => {
        confirmed.delete(b)
        morph(() => {
          update()
          controls(b)[0]?.focus()
        })
      },
    })
    b.append(card.el)
    cards.set(b, card)
    const ok = b.querySelector<HTMLButtonElement>('[data-block-ok]')
    if (ok) {
      ok.hidden = false
      ok.addEventListener('click', () => confirm(b))
    }
    // Answers already known (a returning customer) start folded.
    if (controls(b).every((el) => !check(el, form))) confirmed.add(b)
  }

  const fill = (b: HTMLElement) =>
    cards.get(b)?.set(
      kind(b) === 'contact'
        ? [valueOf('billing_email'), valueOf('billing_phone')]
        : [[firstName(), valueOf('billing_last_name')].filter(Boolean).join(' ')],
    )

  // Where the conversation stands: the first unanswered block (-1 once all are).
  const frontier = () => blocks.findIndex((b) => !done(b))

  // The first thing to answer in a block: a field, the address search or the Oui radio.
  const entry = (b: HTMLElement) =>
    b.querySelector<HTMLElement>(
      '[data-block-edit] .field__control, .address-search:not([hidden]) input, .address-edit:not([hidden]) .field__control, [data-same-choice], [data-shipping-fields]:not([hidden]) input[role="combobox"]',
    )

  let last = frontier()

  function update(moveFocus = false) {
    const at = frontier()
    blocks.forEach((b, i) => {
      const isDone = done(b)
      // Answered blocks stay as cards; the open one shows; the ones after it wait.
      b.hidden = !isDone && i !== at
      if (simple(b)) {
        const edit = b.querySelector<HTMLElement>('[data-block-edit]')
        if (edit) edit.hidden = isDone
        b.querySelectorAll<HTMLElement>('.flow__question, .flow__why').forEach((q) => (q.hidden = isDone))
        cards.get(b)!.el.hidden = !isDone
        if (isDone) fill(b)
      }
      // The address question gives way to its card.
      if (kind(b) === 'billing') b.querySelector<HTMLElement>('.flow__question')!.hidden = isDone
    })
    root.querySelectorAll('[data-first-name]').forEach((n) => (n.textContent = firstName() ? ` ${firstName()}` : ''))
    // An answer (a block confirmed, an address picked or saved) takes the visitor to
    // the next open question, or to the step's Continuer once all are answered.
    if (moveFocus) {
      const next = at >= 0 ? entry(blocks[at]) : form.querySelector<HTMLElement>('[data-next]')
      window.setTimeout(() => next?.focus(), 0)
    }
    if (at !== last) blocks[at]?.classList.add('flow__block--enter')
    last = at
    onUpdate?.()
  }

  function confirm(b: HTMLElement) {
    const errors = validate(controls(b), form)
    if (errors.length) {
      errors[0].el.focus()
      return
    }
    confirmed.add(b)
    morph(() => update(true))
    onAnswer?.()
  }

  update()

  return {
    /** Every block is answered: the step can continue. */
    complete: () => frontier() === -1,
    /** Re-reads the blocks (an address or the delivery answer changed). */
    update,
    /** Enter in an open name or contact block confirms it; true when it did. */
    enter(): boolean {
      const at = frontier()
      const b = blocks[at]
      if (at < 0 || !simple(b)) return false
      confirm(b)
      return true
    },
    /** Opens the block holding a field Woo refused after the order was posted. */
    openFor(el: Element) {
      const b = blocks.find((x) => x.contains(el))
      if (!b) return
      if (simple(b)) confirmed.delete(b)
      const group = el.closest<HTMLElement>('[data-address]')?.dataset.address
      if (group) lookups.get(group)?.edit()
      update()
    },
  }
}
