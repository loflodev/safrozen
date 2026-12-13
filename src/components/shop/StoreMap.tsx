import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { mapsUrl, type LatLng, type Store } from '../../shop/stores'
import { layoutPins, STREET_ZOOM, type PinLayout } from '../spreadPins'
import './StoreMap.css'

const MONTREAL: L.LatLngExpression = [45.55, -73.65]

// Chip-gradient pins (white glyph); the visitor is an ink dot.
const PIN = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`
// `off` nudges a pin that would sit on another (spreadPins.ts); its popup follows it.
const pinIcon = (active: boolean, [dx, dy]: [number, number] = [0, 0]) =>
  L.divIcon({ className: '', html: `<span class="store-pin${active ? ' store-pin--active' : ''}">${PIN}</span>`, iconSize: [40, 40], iconAnchor: [20 - dx, 20 - dy], popupAnchor: [dx, dy - 22] })
// A crowd of stores that would cover each other at this zoom: one pin with their number.
const groupIcon = (count: number, active: boolean) =>
  L.divIcon({ className: '', html: `<span class="store-pin store-pin--group${active ? ' store-pin--active' : ''}">${count}</span>`, iconSize: [40, 40], iconAnchor: [20, 20] })
const youIcon = L.divIcon({ className: '', html: '<span class="store-you"></span>', iconSize: [22, 22], iconAnchor: [11, 11] })

// Popup: name, address and the Google Maps link, built as DOM (no HTML strings).
function popup(store: Store) {
  const el = document.createElement('div')
  el.className = 'store-popup'
  const name = el.appendChild(document.createElement('strong'))
  name.textContent = store.name
  const addr = el.appendChild(document.createElement('span'))
  addr.textContent = `${store.address}, ${store.city}`
  const link = el.appendChild(document.createElement('a'))
  link.href = mapsUrl(store)
  link.target = '_blank'
  link.rel = 'noreferrer'
  link.textContent = 'Ouvrir dans Google Maps'
  return el
}

/*
 * Leaflet map on OpenStreetMap tiles. One-finger drag is off on touch screens
 * so the page still scrolls over the map; pinch and the +/- buttons zoom.
 */
export default function StoreMap({
  stores,
  nearest,
  origin,
  selectedId,
  onSelect,
}: {
  stores: Store[]
  nearest: Store[]
  origin: LatLng | null
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markersRef = useRef(new Map<string, L.Marker>())
  const youRef = useRef<L.Marker | null>(null)
  const onSelectRef = useRef(onSelect)
  useEffect(() => {
    onSelectRef.current = onSelect
  })
  // Pins that would cover each other: grouped under one counted pin, or nudged apart at street level (spreadPins.ts).
  // Laid out again at each zoom; the selected store comes first, so it keeps its own spot.
  const layoutRef = useRef<PinLayout>({ groups: [], offsets: new Map() })
  const crowdsRef = useRef<L.LayerGroup | null>(null)
  const storesRef = useRef(stores)
  const selectedRef = useRef(selectedId)
  const relayout = useRef(() => {
    const map = mapRef.current
    if (!map || !crowdsRef.current) return
    const all = storesRef.current
    const order = [...all].sort((a, b) => Number(b.id === selectedRef.current) - Number(a.id === selectedRef.current))
    const layout = (layoutRef.current = layoutPins(map, order.map((st) => [st.id, L.latLng(st.lat, st.lng)])))
    crowdsRef.current.clearLayers()
    markersRef.current.forEach((m, id) => {
      if (!layout.offsets.has(id)) return void m.remove()
      m.setIcon(pinIcon(id === selectedRef.current, layout.offsets.get(id)))
      if (!map.hasLayer(m)) m.addTo(map)
    })
    for (const ids of layout.groups) {
      const bounds = L.latLngBounds(all.filter((st) => ids.includes(st.id)).map((st) => [st.lat, st.lng] as L.LatLngTuple))
      L.marker(bounds.getCenter(), { icon: groupIcon(ids.length, ids.includes(selectedRef.current ?? '')), title: `${ids.length} magasins : agrandir la carte`, alt: `${ids.length} magasins`, keyboard: true })
        .on('click', () => map.fitBounds(bounds, { padding: [48, 48], maxZoom: STREET_ZOOM }))
        .addTo(crowdsRef.current)
    }
  })

  useEffect(() => {
    const map = L.map(boxRef.current!, {
      center: MONTREAL,
      zoom: 10,
      scrollWheelZoom: false,
      dragging: !L.Browser.mobile,
    })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map)
    mapRef.current = map
    crowdsRef.current = L.layerGroup().addTo(map)
    const onView = () => relayout.current()
    map.on('zoomend viewreset resize', onView)
    // Leaflet measures its box once; re-measure when the layout settles or changes.
    const ro = new ResizeObserver(() => map.invalidateSize())
    ro.observe(boxRef.current!)
    const markers = markersRef.current
    return () => {
      ro.disconnect()
      map.off('zoomend viewreset resize', onView)
      map.remove()
      mapRef.current = null
      crowdsRef.current = null
      markers.clear()
      youRef.current = null
    }
  }, [])

  // One marker per store.
  useEffect(() => {
    const map = mapRef.current!
    const markers = markersRef.current
    for (const s of stores) {
      const m = L.marker([s.lat, s.lng], { icon: pinIcon(false), title: s.name, alt: s.name, keyboard: true })
        .bindPopup(popup(s), { closeButton: true })
        .on('click', () => onSelectRef.current(s.id))
        .addTo(map)
      markers.set(s.id, m)
    }
    storesRef.current = stores
    relayout.current()
    return () => {
      markers.forEach((m) => m.remove())
      markers.clear()
    }
  }, [stores])

  // Every store at first; after a search, the visitor's point and the nearest stores.
  useEffect(() => {
    const map = mapRef.current!
    map.invalidateSize()
    youRef.current?.remove()
    youRef.current = null
    const points = (origin ? nearest : stores).map((s) => [s.lat, s.lng] as L.LatLngTuple)
    if (origin) {
      youRef.current = L.marker([origin.lat, origin.lng], { icon: youIcon, title: 'Votre position', alt: 'Votre position', zIndexOffset: 1000 }).addTo(map)
      points.push([origin.lat, origin.lng])
    }
    // No animation: the selected store's pan follows at once and would cut a zoom short.
    map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: origin ? 14 : 12, animate: false })
    relayout.current()
  }, [origin, nearest, stores])

  // The selected store: its pin turns ink, the map pans to it and opens its popup.
  useEffect(() => {
    const map = mapRef.current!
    selectedRef.current = selectedId
    relayout.current()
    if (!selectedId) {
      map.closePopup()
      return
    }
    const m = markersRef.current.get(selectedId)
    if (!m) return
    // A store inside a counted pin: zoom in to street level first, where it has its own pin.
    if (!layoutRef.current.offsets.has(selectedId)) {
      map.once('zoomend', () => m.openPopup())
      map.setView(m.getLatLng(), STREET_ZOOM, { animate: false })
      return
    }
    map.panTo(m.getLatLng())
    m.openPopup()
  }, [selectedId, stores])

  return <div className="store-map" ref={boxRef} role="region" aria-label="Carte des magasins" />
}
