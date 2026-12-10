import { byId, CATALOG, type CatalogItem } from './catalog'

// Combos (§18), as WordPress's safrozen-core/combos.php: a pack of exactly `size` boxes the
// customer composes among its flavours, sold from the flavours' own stock.

export type Mix = Record<string, number>
type Line = { key: string; id: string; quantity: number; mix?: Mix }

/** A cart line's identity: the product, and for a combo its mix (identical mixes merge). */
export const lineKey = (id: string, mix?: Mix) =>
  mix
    ? `${id}|${Object.entries(mix)
        .filter(([, n]) => n > 0)
        .map(([f, n]) => `${f}:${n}`)
        .join(',')}`
    : id

/** "Legim Express au Lalo" → "Lalo". */
export function flavourName(item: CatalogItem) {
  const name = item.name.replace(/^Legim Express\s*[-–—]?\s*/u, '').replace(/^(au|aux|à la|à l[’']|à)\s*/iu, '')
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : item.name
}

/** "2 × Lalo, 1 × Chayotte". */
export const mixText = (mix: Mix) =>
  Object.entries(mix)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${n} × ${byId(id) ? flavourName(byId(id)!) : id}`)
    .join(', ')

/** Boxes the cart asks of each flavour: single lines plus each combo's mix × quantity (`skip` leaves a line out). */
export function demand(lines: Line[], skip?: string): Record<string, number> {
  const d: Record<string, number> = {}
  for (const l of lines) {
    if (l.key === skip) continue
    if (l.mix) for (const [id, n] of Object.entries(l.mix)) d[id] = (d[id] ?? 0) + n * l.quantity
    else d[l.id] = (d[l.id] ?? 0) + l.quantity
  }
  return d
}

/** What's left of a flavour after the cart. */
export const left = (id: string, d: Record<string, number>) => Math.max(0, (byId(id)?.stock ?? 0) - (d[id] ?? 0))

/** The mix ready on the page: boxes shared out evenly within the rules and what's left; empty when they can't fill it. */
export function defaultMix(item: CatalogItem, d: Record<string, number> = {}): Mix {
  const combo = item.combo
  if (!combo) return {}
  const cap = Object.fromEntries(combo.flavours.map((id) => [id, Math.min(left(id, d), combo.maxEach ?? combo.size)]))
  const mix: Mix = Object.fromEntries(combo.flavours.map((id) => [id, 0]))
  for (let need = combo.size; need > 0; need--) {
    const open = combo.flavours.filter((id) => mix[id] < cap[id])
    if (!open.length) return {}
    open.sort((a, b) => mix[a] - mix[b] || cap[b] - cap[a])
    mix[open[0]]++
  }
  const chosen = Object.fromEntries(Object.entries(mix).filter(([, n]) => n > 0))
  return Object.keys(chosen).length >= (combo.minKinds ?? 1) ? chosen : {}
}

/** Can the flavours fill one of this combo (the shop's "Bientôt de retour")? */
export const comboAvailable = (item: CatalogItem) => Object.keys(defaultMix(item)).length > 0

/** What's wrong with adding `qty` of this mix (null when nothing is). */
export function mixError(item: CatalogItem, mix: Mix, qty: number, d: Record<string, number>): string | null {
  const combo = item.combo!
  const chosen = Object.entries(mix).filter(([, n]) => n > 0)
  const total = chosen.reduce((s, [, n]) => s + n, 0)
  if (total !== combo.size) return `Choisissez exactement ${combo.size} boîtes pour ${item.name}.`
  if (chosen.length < (combo.minKinds ?? 1)) return `Choisissez au moins ${combo.minKinds} saveurs différentes pour ${item.name}.`
  for (const [id, n] of chosen) {
    const flavour = byId(id)
    if (!flavour || !combo.flavours.includes(id)) return `Cette saveur n’est pas proposée dans ${item.name}.`
    if (combo.maxEach && n > combo.maxEach) return `Pas plus de ${combo.maxEach} × ${flavourName(flavour)} dans ${item.name}.`
    const l = left(id, d)
    if (n * qty > l) return l > 0 ? `Il ne reste que ${l} ${flavour.name} (votre panier compris).` : `${flavour.name} est épuisé pour l’instant.`
  }
  return null
}

/** Shown but not sold alone (never a combo). */
export const isShowcase = (item: CatalogItem) => !item.combo && !!item.showcase

/** The combo a showcase item leads to: one that offers it, available ones first, then the smallest (the trio). */
export function showcaseCombo(item: CatalogItem): CatalogItem | undefined {
  return CATALOG.filter((c) => c.combo?.flavours.includes(item.id))
    .map((c) => ({ c, rank: [comboAvailable(c) ? 0 : 1, c.combo!.size] }))
    .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1])[0]?.c
}

/** "Composer un trio" / "Composer mon trio" / "Composer un pack de 6". */
export const comboCta = (combo: CatalogItem, mine = false) =>
  combo.combo!.size === 3 ? (mine ? 'Composer mon trio' : 'Composer un trio') : `Composer ${mine ? 'mon' : 'un'} pack de ${combo.combo!.size}`
