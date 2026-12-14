/*
 * The − n + pill (QuantityStepper.tsx) on server-drawn pages: the buttons
 * step the real number input within its min and max and keep their own
 * limit state; onChange gets the new value.
 */

// A button at its limit stays focusable (aria-disabled, never disabled, which would drop the focus to the
// page); a press there nudges it instead of doing nothing.
export function setLimit(btn: HTMLButtonElement | undefined, at: boolean) {
  if (!btn) return
  btn.disabled = false
  if (at) btn.setAttribute('aria-disabled', 'true')
  else btn.removeAttribute('aria-disabled')
}

export const atLimit = (btn: HTMLElement) => btn.getAttribute('aria-disabled') === 'true'

export function nudge(btn: HTMLElement) {
  btn.removeAttribute('data-nudge')
  void btn.offsetWidth // restart the animation on a quick second press
  btn.setAttribute('data-nudge', '')
  btn.addEventListener('animationend', () => btn.removeAttribute('data-nudge'), { once: true })
}

export function initStepper(root: HTMLElement, onChange?: (n: number) => void) {
  const input = root.querySelector<HTMLInputElement>('.stepper__input')
  if (!input) return
  const [minus, plus] = [...root.querySelectorAll<HTMLButtonElement>('[data-step]')]
  // A real 0 is allowed (a combo's flavour can be left out); no min at all means 1.
  const min = input.min === '' ? 1 : Number(input.min)
  const max = Number(input.max) || Infinity
  const sync = () => {
    const n = Number(input.value)
    setLimit(minus, n <= min)
    setLimit(plus, n >= max)
  }
  root.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-step]')
    if (!btn) return
    if (atLimit(btn)) {
      nudge(btn)
      return
    }
    const n = Math.max(min, Math.min(max, (Number(input.value) || min) + Number(btn.dataset.step)))
    input.value = String(n)
    sync()
    onChange?.(n)
  })
  input.addEventListener('input', () => {
    const n = Number(input.value)
    if (input.value === '' || !Number.isFinite(n)) return
    sync()
    onChange?.(Math.max(min, Math.min(max, n)))
  })
  // A typed value out of range comes back inside it.
  input.addEventListener('change', () => {
    input.value = String(Math.max(min, Math.min(max, Number(input.value) || min)))
    sync()
  })
  sync()
}
