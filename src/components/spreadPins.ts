// Store pins that land on (or close to) each other at the current zoom are nudged apart around the first one, so each
// keeps a full tap target (WCAG 2.5.8; two shops in one mall shared a spot and covered each other).
// The same file is src/components/spreadPins.ts in the React prototype: keep the two identical.
import type L from 'leaflet'

const GAP = 44 // px between pin centres: a 40px pin plus room around it
// Free spots around a crowded one, nearest first: rings of 6, 12 and 18 (a honeycomb), each starting straight up. At
// the whole-province zoom about 15 Montréal stores share one spot, so two rings weren't enough.
const SPOTS: [number, number][] = [1, 2, 3].flatMap((ring) =>
  Array.from({ length: 6 * ring }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / (6 * ring)
    return [Math.round(ring * GAP * Math.cos(a)), Math.round(ring * GAP * Math.sin(a))] as [number, number]
  }),
)

/** Each pin's offset in pixels from its own spot, so no two pins are closer than GAP. */
export function pinOffsets(map: L.Map, pins: [string, L.LatLng][]): Map<string, [number, number]> {
  const placed: { x: number; y: number }[] = []
  const offsets = new Map<string, [number, number]>()
  for (const [id, at] of pins) {
    const p = map.latLngToContainerPoint(at)
    const free = (x: number, y: number) => placed.every((q) => Math.hypot(q.x - x, q.y - y) >= GAP)
    let off: [number, number] = [0, 0]
    if (!free(p.x, p.y)) off = SPOTS.find(([dx, dy]) => free(p.x + dx, p.y + dy)) ?? off
    placed.push({ x: p.x + off[0], y: p.y + off[1] })
    offsets.set(id, off)
  }
  return offsets
}
