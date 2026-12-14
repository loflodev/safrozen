/*
 * One address of the checkout (billing_ or shipping_) in three modes
 * (CLAUDE.md §17):
 *   search: one field; the visitor types any part of the address and picks a
 *           suggestion (safrozen-core's /legim/v1/places/*, Google Places);
 *   card:   the address as a few lines, with "Modifier";
 *   edit:   WooCommerce's own fields, pre-filled, with Enregistrer / Annuler.
 * Woo's fields are the truth in every mode: they are what the order posts, so
 * Woo's checks, saving and delivery rates keep working. Without JS they simply
 * stay on the page.
 */

import { show } from './form'
import { ICONS } from './icons'
import { recapCard } from './recap'

type Mode = 'search' | 'card' | 'edit'
type Hit = { id: string; main: string; secondary: string }
type Address = Record<'address_1' | 'address_2' | 'city' | 'state' | 'postcode' | 'country', string> & { partial?: boolean }

const API = '/wp-json/legim/v1/places'
const EXAMPLES = ['4520, boulevard Saint-Laurent', 'H2T 1R2', '1250, rue Fleury Est, Montréal']
const ROTATE_MS = 3000
// A search goes out once typing pauses this long (a fast typist's keys come ~100–200ms apart),
// so a whole word costs one request, not one per letter.
const DEBOUNCE_MS = 350
const FIELDS = ['first_name', 'last_name', 'phone', 'address_1', 'address_2', 'city', 'state', 'postcode', 'country'] as const

let uid = 0
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...kids: (Node | string)[]) => {
  const node: HTMLElementTagNameMap[K] = Object.assign(document.createElement(tag), props)
  node.append(...kids)
  return node
}

/**
 * A version 4 UUID for Google's session token. crypto.randomUUID() exists only on
 * secure pages (HTTPS, localhost), so plain-HTTP sites like a Local install build
 * it from crypto.getRandomValues(), which every page has.
 */
const sessionToken = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('') // taste-skill-ignore: hex bytes of an ID, not a visible label
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** "h2t1r2" → "H2T 1R2"; anything else is left as typed. */
const formatPostcode = (v: string) => {
  const raw = v.replace(/\s/g, '').toUpperCase()
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(raw) ? `${raw.slice(0, 3)} ${raw.slice(3)}` : v.trim()
}

type Options = {
  /** Called once the address changed (picked or saved): Woo recalculates the delivery. */
  onChange?: () => void
  /** Called on every mode change (checkoutFlow.ts follows which parts are answered). */
  onMode?: (mode: Mode) => void
  /** Checks the edit fields and shows their errors; true when they are valid. */
  validate?: (root: HTMLElement) => boolean
}

export function initAddressLookup(group: HTMLElement, { onChange, onMode, validate }: Options = {}) {
  const type = group.dataset.address ?? 'billing'
  const field = (name: (typeof FIELDS)[number]) => group.querySelector<HTMLInputElement | HTMLSelectElement>(`#${type}_${name}`)
  const value = (name: (typeof FIELDS)[number]) => field(name)?.value.trim() ?? ''
  const id = `lookup-${type}-${++uid}`

  /* Edit mode: the existing fields, moved into a box with its two buttons. */
  const edit = el('div', { className: 'address-edit', hidden: true })
  edit.dataset.addressEdit = ''
  const fields = el('div', { className: 'form-grid form-grid--2' })
  fields.append(...group.children)
  // Woo lists the country first; when it can be chosen at all, it reads better last.
  const country = group.ownerDocument.getElementById(`${type}_country`)
  if (country instanceof HTMLSelectElement) fields.append(country.closest('.field') ?? country)
  group.classList.remove('form-grid', 'form-grid--2')
  const save = el('button', { type: 'button', className: 'btn-chip', textContent: 'Enregistrer' })
  const cancel = el('button', { type: 'button', className: 'btn-ghost', textContent: 'Annuler' })
  const editNote = el('p', { className: 'notice address-edit__note', hidden: true })
  edit.append(editNote, fields, el('div', { className: 'address-edit__actions' }, save, cancel))

  /* Search mode: an ARIA 1.2 combobox. */
  const input = el('input', {
    id: `${id}-input`,
    type: 'text',
    className: 'field__control address-search__input',
    autocomplete: 'off',
    placeholder: EXAMPLES[0],
  })
  input.setAttribute('role', 'combobox')
  input.setAttribute('aria-autocomplete', 'list')
  input.setAttribute('aria-expanded', 'false')
  input.setAttribute('aria-controls', `${id}-list`)
  input.setAttribute('aria-required', 'true')
  input.setAttribute('aria-describedby', `${id}-help`)
  input.setAttribute('enterkeyhint', 'search')
  input.setAttribute('autocapitalize', 'off')
  input.setAttribute('spellcheck', 'false')
  input.dataset.rule = `address:${type}`
  const list = el('ul', { id: `${id}-list`, className: 'address-search__list', hidden: true })
  list.setAttribute('role', 'listbox')
  list.setAttribute('aria-label', 'Adresses suggérées')
  // Shown while a search is pending (the pause, then the request): typing feels answered.
  const spinner = el('span', { className: 'btn-spinner address-search__spinner' })
  spinner.setAttribute('aria-hidden', 'true')
  const status = el('p', { className: 'visually-hidden' })
  status.setAttribute('aria-live', 'polite')
  const manual = el('button', { type: 'button', className: 'link address-search__manual', textContent: 'Saisir l’adresse à la main' })
  const search = el(
    'div',
    { className: 'field address-search' },
    el('label', { className: 'field__label', htmlFor: input.id, textContent: 'Adresse' }),
    el('div', { className: 'address-search__box' }, input, spinner, list),
    el('p', { id: `${id}-help`, className: 'field__help', textContent: 'Commencez par le numéro et la rue, ou par le code postal.' }),
    manual,
    status,
  )

  /* Card mode (recap.ts, like the names and contact cards). */
  const card = recapCard({
    icon: ICONS.pin,
    label: type === 'shipping' ? 'Livraison à' : 'Adresse de facturation',
    what: type === 'shipping' ? 'l’adresse de livraison' : 'l’adresse de facturation',
    onEdit: () => setMode('edit', true),
  })

  group.append(search, card.el, edit)

  let mode: Mode = 'search'
  let before: Mode = 'search'
  let saved: Record<string, string> = {}

  const snapshot = () => Object.fromEntries(FIELDS.map((n) => [n, field(n)?.value ?? '']))
  const restore = (values: Record<string, string>) =>
    FIELDS.forEach((n) => {
      const f = field(n)
      if (f && values[n] !== undefined) f.value = values[n]
    })
  const complete = () => !!(value('address_1') && value('city') && value('postcode'))

  const describe = () => {
    const state = field('state')
    const province = state instanceof HTMLSelectElement ? state.value || '' : value('state')
    const name = type === 'shipping' ? [value('first_name'), value('last_name')].filter(Boolean).join(' ') : ''
    const town = [value('city'), province && `(${province})`, value('postcode')].filter(Boolean).join(' ')
    return [name, value('address_1'), value('address_2'), town].filter(Boolean)
  }

  const setMode = (next: Mode, focus = false) => {
    if (next !== mode) before = mode
    mode = next
    search.hidden = next !== 'search'
    card.el.hidden = next !== 'card'
    edit.hidden = next !== 'edit'
    if (next !== 'edit') editNote.hidden = true
    if (next === 'card') card.set(describe())
    if (next !== 'search') show(input, null) // the search's own error no longer applies
    if (next === 'edit') saved = snapshot()
    group.dataset.mode = next
    onMode?.(next)
    if (!focus) return
    if (next === 'card') card.edit.focus()
    else if (next === 'search') input.focus()
    else (field('address_1') ?? edit.querySelector<HTMLElement>('.field__control'))?.focus()
  }

  const changed = () => {
    field('postcode')?.dispatchEvent(new Event('change', { bubbles: true }))
    onChange?.()
  }

  /* Suggestions. */

  let session = ''
  let timer = 0
  let asked = 0
  let hits: Hit[] = []
  let active = -1
  // Each query's answer is kept, so backspacing to an earlier query, or typing it again, asks
  // nothing; a newer keystroke cancels the request still in flight.
  const answers = new Map<string, Hit[]>()
  let lastQuery = ''
  let inflight: AbortController | null = null
  const loading = (on: boolean) => search.toggleAttribute('data-loading', on)

  const close = () => {
    list.hidden = true
    input.setAttribute('aria-expanded', 'false')
    input.removeAttribute('aria-activedescendant')
    active = -1
  }

  const highlight = (i: number) => {
    active = i
    list.querySelectorAll('[role="option"]').forEach((o, n) => o.setAttribute('aria-selected', String(n === i)))
    if (i >= 0) {
      input.setAttribute('aria-activedescendant', `${id}-opt-${i}`)
      list.children[i]?.scrollIntoView({ block: 'nearest' })
    } else input.removeAttribute('aria-activedescendant')
  }

  const render = () => {
    list.replaceChildren(
      ...hits.map((h, i) => {
        const option = el('li', { id: `${id}-opt-${i}`, className: 'address-search__option' }, el('span', { className: 'address-search__main', textContent: h.main }))
        if (h.secondary) option.append(el('span', { className: 'address-search__secondary', textContent: h.secondary }))
        option.setAttribute('role', 'option')
        option.setAttribute('aria-selected', 'false')
        return option
      }),
    )
    list.hidden = !hits.length
    input.setAttribute('aria-expanded', String(!!hits.length))
    status.textContent = hits.length ? `${hits.length} adresse${hits.length > 1 ? 's' : ''} trouvée${hits.length > 1 ? 's' : ''}.` : 'Aucune adresse trouvée.'
    active = -1
  }

  // The search can't answer (no key, a Google error, too many searches, offline): the fields open.
  const unavailable = () => {
    close()
    editNote.textContent = 'La recherche d’adresse ne répond pas. Saisissez l’adresse ci-dessous.'
    setMode('edit', true)
    editNote.hidden = false
  }

  const answer = (q: string, found: Hit[]) => {
    hits = found
    lastQuery = q
    loading(false)
    if (document.activeElement === input) render()
  }

  const suggest = async (q: string) => {
    const known = answers.get(q.toLowerCase())
    if (known) return answer(q, known)
    const ask = ++asked
    inflight?.abort()
    inflight = new AbortController()
    try {
      session ||= sessionToken()
      const res = await fetch(`${API}/suggest?${new URLSearchParams({ q, session })}`, { signal: inflight.signal })
      if (ask !== asked) return // a later keystroke already asked again
      if (!res.ok) {
        loading(false)
        return unavailable()
      }
      const found = (await res.json()) as Hit[]
      answers.set(q.toLowerCase(), found)
      if (ask === asked) answer(q, found)
    } catch (e) {
      if (ask !== asked || (e as Error).name === 'AbortError') return
      loading(false)
      unavailable()
    }
  }

  const pick = async (hit: Hit) => {
    window.clearTimeout(timer)
    inflight?.abort()
    loading(false)
    close()
    input.value = hit.main
    try {
      const res = await fetch(`${API}/details?${new URLSearchParams({ id: hit.id, session })}`)
      session = '' // the session ends with the details call
      if (!res.ok) return unavailable()
      const { partial, ...address } = (await res.json()) as Address
      restore({ ...address, postcode: formatPostcode(address.postcode) })
      input.value = ''
      if (partial || !complete()) {
        setMode('edit', true)
        editNote.textContent = 'Ajoutez le numéro civique de l’adresse.'
        editNote.hidden = false
      } else setMode('card', true)
      changed()
    } catch {
      unavailable()
    }
  }

  input.addEventListener('input', () => {
    window.clearTimeout(timer)
    const q = input.value.trim().replace(/\s+/g, ' ')
    if (q.length < 3) {
      ++asked // an answer still on its way no longer applies
      inflight?.abort()
      loading(false)
      hits = []
      lastQuery = ''
      close()
      return
    }
    if (q === lastQuery) return // only spaces changed: the list already answers it
    loading(true)
    timer = window.setTimeout(() => suggest(q), DEBOUNCE_MS)
  })

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (list.hidden) {
        if (hits.length) render()
        return
      }
      e.preventDefault()
      const last = hits.length - 1
      if (e.key === 'ArrowDown') highlight(active >= last ? 0 : active + 1)
      else highlight(active <= 0 ? last : active - 1)
    } else if (e.key === 'Enter') {
      // Enter picks the highlighted address, or the only one; it never submits the step.
      e.preventDefault()
      const hit = hits[active] ?? (hits.length === 1 ? hits[0] : undefined)
      if (hit && !list.hidden) pick(hit)
    } else if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault()
      close()
    }
  })

  // A press on a suggestion keeps focus in the field (no blur check, no flicker) until it is picked, and
  // highlights it at once: on a phone the release waits on a network look-up.
  list.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    const option = (e.target as HTMLElement).closest('[role="option"]')
    if (option) highlight([...list.children].indexOf(option))
  })
  list.addEventListener('click', (e) => {
    const option = (e.target as HTMLElement).closest('[role="option"]')
    const i = option ? [...list.children].indexOf(option) : -1
    if (hits[i]) pick(hits[i])
  })
  input.addEventListener('blur', () => window.setTimeout(close, 0))
  input.addEventListener('focus', () => hits.length && input.value.trim().length >= 3 && render())

  /* Card and edit. */

  manual.addEventListener('click', () => setMode('edit', true))
  cancel.addEventListener('click', () => {
    restore(saved)
    setMode(before === 'edit' ? 'search' : before, true)
  })
  save.addEventListener('click', () => {
    // The checkout's checks (form.ts) run on these fields; the first error takes focus.
    if (validate && !validate(fields)) {
      fields.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    changed()
    setMode('card', true)
  })
  field('postcode')?.addEventListener('blur', (e) => {
    const f = e.target as HTMLInputElement
    f.value = formatPostcode(f.value)
  })

  /* The placeholder cycles through examples while the field waits, empty and in view. */

  let shown = 0
  let visible = false
  new IntersectionObserver(([entry]) => (visible = entry.isIntersecting)).observe(input)
  window.setInterval(() => {
    if (reduced() || !visible || mode !== 'search' || input.value || document.activeElement === input) return
    input.classList.add('is-swapping')
    window.setTimeout(() => {
      shown = (shown + 1) % EXAMPLES.length
      input.placeholder = EXAMPLES[shown]
      input.classList.remove('is-swapping')
    }, 200)
  }, ROTATE_MS)

  // A returning customer's address (or a page Woo drew again) starts as a card.
  setMode(complete() ? 'card' : 'search')

  return {
    get mode() {
      return mode
    },
    /** Opens the fields (Woo refused part of the address after the order was posted). */
    edit() {
      if (mode !== 'edit') setMode('edit')
    },
    /** Pre-fills empty fields (the recipient's name from the billing one). */
    fill(values: Partial<Record<(typeof FIELDS)[number], string>>) {
      for (const [k, v] of Object.entries(values)) {
        const f = field(k as (typeof FIELDS)[number])
        if (f && !f.value && v) f.value = v
      }
      if (mode === 'card') setMode('card')
    },
  }
}
