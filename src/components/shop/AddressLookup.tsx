import { useEffect, useRef, useState } from 'react'
import { PinIcon } from '../icons'
import { addressNames, formatPostcode, searchAddresses, type AddressPrefix, type FoundAddress } from '../../shop/address'
import AddressFields from './AddressFields'
import RecapCard from './RecapCard'
import './AddressLookup.css'

type Values = Record<string, string>
type FieldProps = ReturnType<Parameters<typeof AddressFields>[0]['field']>

const EXAMPLES = ['4520, boulevard Saint-Laurent', 'H2T 1R2', '1250, rue Fleury Est, Montréal']
const ROTATE_MS = 3000
// As WordPress's addressLookup.ts: one search once typing pauses (the mock answers at once).
const DEBOUNCE_MS = 350

// One checkout address (§17), as WordPress's addressLookup.ts: a search with
// suggestions, then a card with "Modifier", then the fields to edit. The mode
// lives in the form values (`${prefix}_mode`) so the step's checks can see it.
export default function AddressLookup({
  prefix,
  values: v,
  field,
  set,
  validate,
  clearError,
  onAnswered,
  names = false,
}: {
  prefix: AddressPrefix
  values: Values
  field: (name: string) => FieldProps
  set: (patch: Values) => void
  /** Checks these fields and shows their errors; returns them. */
  validate: (names: string[]) => { id: string; message: string }[]
  /** Drops a field's error (the search's, once an address is chosen). */
  clearError: (name: string) => void
  /** An address was picked or saved: the checkout moves on to its next question. */
  onAnswered?: () => void
  names?: boolean
}) {
  const mode = v[`${prefix}_mode`]
  const search = field(`${prefix}_search`)
  const [hits, setHits] = useState<FoundAddress[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [placeholder, setPlaceholder] = useState(0)
  const [swapping, setSwapping] = useState(false)
  const [loading, setLoading] = useState(false)
  const debounce = useRef(0)
  const saved = useRef<Values>({})
  const focusNext = useRef<'card' | 'edit' | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const id = `${prefix}-lookup`
  const keys = addressNames(prefix).concat(`${prefix}_address2`)

  const setMode = (next: 'search' | 'card' | 'edit') => {
    if (next !== 'search') clearError(search.id)
    if (next === 'edit') saved.current = Object.fromEntries(keys.map((k) => [k, v[k] ?? '']))
    focusNext.current = next === 'search' ? null : next
    set({ [`${prefix}_mode`]: next })
  }

  // Focus follows the mode: "Modifier" on the card, the street in the fields.
  useEffect(() => {
    if (!focusNext.current || focusNext.current !== mode) return
    focusNext.current = null
    if (mode === 'card') root.current?.querySelector<HTMLElement>('.recap-card__edit')?.focus()
    else document.getElementById(`${prefix}_address1`)?.focus()
  }, [mode, prefix])

  // The placeholder cycles through examples while the field waits, empty (none with reduced motion).
  useEffect(() => {
    if (mode !== 'search' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => {
      if (search.value || document.activeElement?.id === search.id) return
      setSwapping(true)
      window.setTimeout(() => {
        setPlaceholder((n) => (n + 1) % EXAMPLES.length)
        setSwapping(false)
      }, 200)
    }, ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [mode, search.value, search.id])

  const pick = (a: FoundAddress) => {
    window.clearTimeout(debounce.current)
    setLoading(false)
    setOpen(false)
    clearError(search.id)
    set({
      [`${prefix}_address1`]: a.address1,
      [`${prefix}_city`]: a.city,
      [`${prefix}_province`]: a.province,
      [`${prefix}_postcode`]: formatPostcode(a.postcode),
      [`${prefix}_search`]: '',
      [`${prefix}_mode`]: 'card',
    })
    focusNext.current = onAnswered ? null : 'card'
    onAnswered?.()
  }

  if (mode === 'card') {
    const name = names ? [v[`${prefix}_firstName`], v[`${prefix}_lastName`]].filter(Boolean).join(' ') : ''
    const town = [v[`${prefix}_city`], `(${v[`${prefix}_province`]})`, v[`${prefix}_postcode`]].join(' ')
    const lines = [name, v[`${prefix}_address1`], v[`${prefix}_address2`], town].filter(Boolean)
    return (
      <div ref={root}>
        <RecapCard
          icon={<PinIcon />}
          label={prefix === 'shipping' ? 'Livraison à' : 'Adresse de facturation'}
          what={prefix === 'shipping' ? 'l’adresse de livraison' : 'l’adresse de facturation'}
          lines={lines}
          onEdit={() => setMode('edit')}
        />
      </div>
    )
  }

  if (mode === 'edit') {
    return (
      <div className="address-edit" ref={root}>
        <AddressFields prefix={prefix} section={prefix} field={field} names={names} />
        <div className="address-edit__actions">
          <button
            type="button"
            className="btn-chip"
            onClick={() => {
              set({ [`${prefix}_postcode`]: formatPostcode(v[`${prefix}_postcode`] ?? '') })
              const errors = validate(addressNames(prefix).filter((n) => names || !/_(firstName|lastName)$/.test(n)))
              if (errors.length) return document.getElementById(errors[0].id)?.focus()
              setMode('card')
              if (onAnswered) {
                focusNext.current = null
                onAnswered()
              }
            }}
          >
            Enregistrer
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              const back = saved.current
              set({ ...back, [`${prefix}_mode`]: back[`${prefix}_address1`] ? 'card' : 'search' })
              focusNext.current = back[`${prefix}_address1`] ? 'card' : null
            }}
          >
            Annuler
          </button>
        </div>
      </div>
    )
  }

  const close = () => {
    setOpen(false)
    setActive(-1)
  }

  return (
    <div className="field address-search" ref={root} data-loading={loading || undefined}>
      <label className="field__label" htmlFor={search.id}>
        Adresse
      </label>
      <div className="address-search__box">
        <input
          id={search.id}
          name={search.name}
          className={`field__control address-search__input${swapping ? ' is-swapping' : ''}`}
          type="text"
          role="combobox"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={EXAMPLES[placeholder]}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open && active >= 0 ? `${id}-opt-${active}` : undefined}
          aria-required
          aria-invalid={search.error ? true : undefined}
          aria-describedby={[search.error && `${search.id}-error`, `${id}-help`].filter(Boolean).join(' ')}
          value={search.value}
          onChange={(e) => {
            search.onChange(e)
            window.clearTimeout(debounce.current)
            const q = e.target.value
            if (q.trim().length < 3) {
              setLoading(false)
              setHits([])
              setOpen(false)
              return
            }
            setLoading(true)
            debounce.current = window.setTimeout(() => {
              const found = searchAddresses(q)
              setLoading(false)
              setHits(found)
              setOpen(found.length > 0)
              setActive(-1)
            }, DEBOUNCE_MS)
          }}
          onBlur={() => {
            search.onBlur()
            window.setTimeout(close, 0)
          }}
          onKeyDown={(e) => {
            if (!open || !hits.length) return
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const last = hits.length - 1
              setActive((a) => (e.key === 'ArrowDown' ? (a >= last ? 0 : a + 1) : a <= 0 ? last : a - 1))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              const hit = hits[active] ?? (hits.length === 1 ? hits[0] : undefined)
              if (hit) pick(hit)
            } else if (e.key === 'Escape') {
              e.preventDefault()
              close()
            }
          }}
        />
        <span className="btn-spinner address-search__spinner" aria-hidden="true" />
        <ul id={`${id}-list`} className="address-search__list" role="listbox" aria-label="Adresses suggérées" hidden={!open}>
          {hits.map((h, i) => (
            <li
              key={h.address1 + h.postcode}
              id={`${id}-opt-${i}`}
              className="address-search__option"
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => {
                // Keep focus in the field, and highlight at once: the release waits on a look-up.
                e.preventDefault()
                setActive(i)
              }}
              onClick={() => pick(h)}
            >
              <span className="address-search__main">{h.address1}</span>
              <span className="address-search__secondary">
                {h.city}, {h.province} {h.postcode}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="field__help" id={`${id}-help`}>
        Commencez par le numéro et la rue, ou par le code postal.
      </p>
      {search.error && (
        <p className="field__error" id={`${search.id}-error`}>
          {search.error}
        </p>
      )}
      <button type="button" className="link address-search__manual" onClick={() => setMode('edit')}>
        Saisir l’adresse à la main
      </button>
      <p className="visually-hidden" aria-live="polite">
        {open ? `${hits.length} adresse${hits.length > 1 ? 's' : ''} trouvée${hits.length > 1 ? 's' : ''}.` : ''}
      </p>
    </div>
  )
}
