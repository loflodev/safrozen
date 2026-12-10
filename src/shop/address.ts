import { postcode, required, type Validator } from './form'
import type { Address } from './orders'

export const PROVINCES = [
  ['QC', 'Québec'],
  ['ON', 'Ontario'],
  ['NB', 'Nouveau-Brunswick'],
] as const

export const provinceName = (code: string) => PROVINCES.find(([c]) => c === code)?.[1] ?? code

const KEYS = ['firstName', 'lastName', 'address1', 'address2', 'city', 'province', 'postcode'] as const
export type AddressPrefix = 'billing' | 'shipping'

// Flat form values for an address, keyed `${prefix}_${field}` like WooCommerce's.
export const addressValues = (prefix: AddressPrefix, a?: Address | null) =>
  Object.fromEntries(KEYS.map((k) => [`${prefix}_${k}`, k === 'province' ? (a?.province ?? 'QC') : (a?.[k] ?? '')])) as Record<string, string>

export const addressNames = (prefix: AddressPrefix) => KEYS.filter((k) => k !== 'address2').map((k) => `${prefix}_${k}`)

export function addressRules<V extends Record<string, string>>(prefix: AddressPrefix): Record<string, Validator<V>> {
  return {
    [`${prefix}_firstName`]: required('Saisissez le prénom.'),
    [`${prefix}_lastName`]: required('Saisissez le nom.'),
    [`${prefix}_address1`]: required("Saisissez l'adresse, par exemple 4520, boulevard Saint-Laurent."),
    [`${prefix}_city`]: required('Saisissez la ville.'),
    [`${prefix}_province`]: required('Choisissez la province.'),
    [`${prefix}_postcode`]: postcode,
  }
}

export const toAddress = (prefix: AddressPrefix, v: Record<string, string>, phone?: string): Address => ({
  firstName: v[`${prefix}_firstName`].trim(),
  lastName: v[`${prefix}_lastName`].trim(),
  address1: v[`${prefix}_address1`].trim(),
  address2: v[`${prefix}_address2`]?.trim() || undefined,
  city: v[`${prefix}_city`].trim(),
  province: v[`${prefix}_province`],
  postcode: v[`${prefix}_postcode`].trim().toUpperCase().replace(/^(\w{3})\s*(\w{3})$/, '$1 $2'),
  phone,
})

/** "h2t1r2" → "H2T 1R2"; anything else is left as typed (addressLookup.ts in WordPress). */
export const formatPostcode = (v: string) => {
  const raw = v.replace(/\s/g, '').toUpperCase()
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(raw) ? `${raw.slice(0, 3)} ${raw.slice(3)}` : v.trim()
}

/** The fields the search fills: enough for a card (street, city, postal code). */
export const addressComplete = (prefix: AddressPrefix, v: Record<string, string>) =>
  !!(v[`${prefix}_address1`]?.trim() && v[`${prefix}_city`]?.trim() && v[`${prefix}_postcode`]?.trim())

export type FoundAddress = { address1: string; city: string; province: string; postcode: string }

// TODO: mock suggestions. WordPress asks Google Places through safrozen-core (/legim/v1/places/*).
const ADDRESS_BOOK: FoundAddress[] = [
  { address1: '4520, boulevard Saint-Laurent', city: 'Montréal', province: 'QC', postcode: 'H2T 1R2' },
  { address1: '1250, rue Fleury Est', city: 'Montréal', province: 'QC', postcode: 'H2C 1R2' },
  { address1: '350, rue Saint-Paul Est', city: 'Montréal', province: 'QC', postcode: 'H2Y 1H2' },
  { address1: '2100, boulevard Le Carrefour', city: 'Laval', province: 'QC', postcode: 'H7S 2J7' },
  { address1: '5800, boulevard Taschereau', city: 'Brossard', province: 'QC', postcode: 'J4W 1M6' },
  { address1: '8475, boulevard Langelier', city: 'Montréal', province: 'QC', postcode: 'H1L 3A9' },
]

const words = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)

/** Addresses where every word typed starts a word of the address ("4520 boul saint", "h2t"). */
export function searchAddresses(query: string): FoundAddress[] {
  const typed = words(query)
  if (!typed.length) return []
  return ADDRESS_BOOK.filter((a) => {
    const known = words(`${a.address1} ${a.city} ${a.postcode} ${a.postcode.replace(' ', '')}`)
    return typed.every((t) => known.some((k) => k.startsWith(t)))
  }).slice(0, 5)
}
