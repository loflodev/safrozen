// Phones: a `.swipe-row` list (Featured, Recipes, Testimonials) scrolls sideways one card at a
// time (CSS scroll snap). This adds the dots under it, the current card's dot drawn as a pill.
// The dots are aria-hidden: the cards themselves are the content.
// The same file is src/components/swipeDots.ts in the React prototype: keep the two identical.

/** Returns a cleanup that removes the dots. */
export function initSwipeDots(row: HTMLElement) {
  const cards = [...row.children] as HTMLElement[]
  if (cards.length < 2) return () => {}
  const dots = document.createElement('div')
  dots.className = 'swipe-dots'
  dots.setAttribute('aria-hidden', 'true')
  dots.append(...cards.map(() => document.createElement('span')))
  row.after(dots)

  const show = (i: number) => [...dots.children].forEach((d, j) => d.toggleAttribute('data-on', i === j))
  show(0)
  // The card mostly in the row's box is the current one.
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) show(cards.indexOf(e.target as HTMLElement))
    },
    { root: row, threshold: 0.6 },
  )
  cards.forEach((c) => seen.observe(c))
  // A row with nothing to focus (the reviews) takes focus itself while it scrolls, for the arrow keys.
  const focusable = row.querySelector('a, button, input, select, textarea, [tabindex]')
  const fit = new ResizeObserver(() => {
    if (focusable) return
    if (row.scrollWidth > row.clientWidth) row.tabIndex = 0
    else row.removeAttribute('tabindex')
  })
  fit.observe(row)
  return () => {
    seen.disconnect()
    fit.disconnect()
    dots.remove()
  }
}
