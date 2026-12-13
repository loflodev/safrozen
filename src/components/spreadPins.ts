// Store pins that would cover each other at the current zoom (WCAG 2.5.8 target size). Until street level they're
// grouped into one pin that shows how many stores it holds (a tap zooms in until they separate), so no store looks
// like it's somewhere it isn't. At street level, stores that still share a spot (two shops in one mall) are nudged
// apart instead.
// The same file is src/components/spreadPins.ts in the React prototype: keep the two identical.
import type L from 'leaflet'

const GAP = 44 // px between pin centres: a 40px pin plus room around it
/** From this zoom pins are nudged apart instead of grouped. */
export const STREET_ZOOM = 15
// Free spots around a crowded one, nearest first: rings of 6, 12 and 18 (a honeycomb), each starting straight up.
const SPOTS: [number, number][] = [1, 2, 3].flatMap((ring) =>
  Array.from({ length: 6 * ring }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / (6 * ring)
    return [Math.round(ring * GAP * Math.cos(a)), Math.round(ring * GAP * Math.sin(a))] as [number, number]
  }),
)

export type PinLayout = {
  /** Stores drawn together as one counted pin (two or more ids each). */
  groups: string[][]
  /** Each other store's nudge in pixels from its own spot. */
  offsets: Map<string, [number, number]>
}

/** Where each pin goes at the map's current zoom. `pins` in priority order: the first of a crowd keeps its spot. */
export function layoutPins(map: L.Map, pins: [string, L.LatLng][]): PinLayout {
  const points = pins.map(([id, at]) => ({ id, p: map.latLngToContainerPoint(at) }))
  const offsets = new Map<string, [number, number]>()
  if (map.getZoom() >= STREET_ZOOM) {
    const placed: { x: number; y: number }[] = []
    for (const { id, p } of points) {
      const free = (x: number, y: number) => placed.every((q) => Math.hypot(q.x - x, q.y - y) >= GAP)
      const off: [number, number] = free(p.x, p.y) ? [0, 0] : (SPOTS.find(([dx, dy]) => free(p.x + dx, p.y + dy)) ?? [0, 0])
      placed.push({ x: p.x + off[0], y: p.y + off[1] })
      offsets.set(id, off)
    }
    return { groups: [], offsets }
  }
  // Each pin joins the first crowd whose first pin is within GAP of it, else starts its own.
  const crowds: { p: L.Point; ids: string[] }[] = []
  for (const { id, p } of points) {
    const crowd = crowds.find((c) => c.p.distanceTo(p) < GAP)
    if (crowd) crowd.ids.push(id)
    else crowds.push({ p, ids: [id] })
  }
  for (const c of crowds) if (c.ids.length === 1) offsets.set(c.ids[0], [0, 0])
  return { groups: crowds.filter((c) => c.ids.length > 1).map((c) => c.ids), offsets }
}
