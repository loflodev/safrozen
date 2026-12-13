// Phones (under 600px): the navbar's logo shrinks while the page scrolls down and comes back
// on the first scroll up (CLAUDE.md §5). Only `data-compact` is set here; navbar.css draws it.
// The same file is src/components/navShrink.ts in the React prototype: keep the two identical.

const PHONE = '(max-width: 599px)'
const TOP = 64 // under this the navbar is always full size
const BACK = 8 // an upward move this long restores it

/** Returns a cleanup that stops it. */
export function initNavShrink(nav: HTMLElement) {
  const ac = new AbortController()
  const on = { signal: ac.signal }
  const phone = window.matchMedia(PHONE)
  let last = window.scrollY
  let frame = 0

  const set = (compact: boolean) => nav.toggleAttribute('data-compact', compact)

  const update = () => {
    frame = 0
    const y = window.scrollY
    // Full size with the menu open or focus inside the navbar.
    if (!phone.matches || y < TOP || nav.dataset.open === 'true' || nav.contains(document.activeElement)) {
      set(false)
      last = y
    } else if (y > last) {
      set(true)
      last = y
    } else if (last - y >= BACK) {
      set(false)
      last = y
    }
  }

  window.addEventListener('scroll', () => (frame ||= requestAnimationFrame(update)), { passive: true, ...on })
  phone.addEventListener('change', update, on)
  nav.addEventListener('focusin', () => set(false), on)
  const watch = new MutationObserver(update)
  watch.observe(nav, { attributes: true, attributeFilter: ['data-open'] })
  update()
  return () => {
    ac.abort()
    watch.disconnect()
    cancelAnimationFrame(frame)
  }
}
