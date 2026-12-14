import type { MouseEvent } from 'react'
import { MinusIcon, PlusIcon } from '../icons'
import './QuantityStepper.css'

// − n + pill. The number is a real input so it can be typed and read out.
export default function QuantityStepper({
  value,
  onChange,
  max,
  min = 1,
  label,
  id,
}: {
  value: number
  onChange: (n: number) => void
  max: number
  min?: number
  label: string
  id: string
}) {
  const set = (n: number) => onChange(Math.max(min, Math.min(max, n)))
  // At its limit a button stays focusable (aria-disabled, never disabled, which drops the focus to the page)
  // and a press nudges it instead of doing nothing.
  const step = (by: number, limit: boolean) => (e: MouseEvent<HTMLButtonElement>) => {
    if (!limit) return set(value + by)
    const btn = e.currentTarget
    btn.removeAttribute('data-nudge')
    void btn.offsetWidth // restart the animation on a quick second press
    btn.setAttribute('data-nudge', '')
    btn.addEventListener('animationend', () => btn.removeAttribute('data-nudge'), { once: true })
  }
  return (
    <div className="stepper">
      <button type="button" className="stepper__btn" data-step="-1" onClick={step(-1, value <= min)} aria-disabled={value <= min || undefined} aria-label={`Retirer un, ${label}`}>
        <MinusIcon />
      </button>
      <label className="visually-hidden" htmlFor={id}>
        Quantité, {label}
      </label>
      <input
        id={id}
        className="stepper__input"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isFinite(n) && e.target.value !== '') set(n)
        }}
      />
      <button type="button" className="stepper__btn" data-step="1" onClick={step(1, value >= max)} aria-disabled={value >= max || undefined} aria-label={`Ajouter un, ${label}`}>
        <PlusIcon />
      </button>
    </div>
  )
}
