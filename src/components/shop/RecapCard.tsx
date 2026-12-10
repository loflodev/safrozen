import { useId, type ReactNode } from 'react'

// An answered part of the checkout folded into a card (§17), as WordPress's
// recap.ts: an icon, a quiet label, the answer on a few lines, and "Modifier".
export default function RecapCard({
  icon,
  label,
  what,
  lines,
  onEdit,
  editRef,
}: {
  icon: ReactNode
  label: string
  /** Read after "Modifier" by screen readers ("le nom"). */
  what: string
  lines: string[]
  onEdit: () => void
  editRef?: React.Ref<HTMLButtonElement>
}) {
  const id = useId()
  // A long e-mail may wrap after its "@".
  const line = (l: string) => {
    const at = l.indexOf('@')
    return at > 0 && !l.includes(' ') ? (
      <>
        {l.slice(0, at + 1)}
        <wbr />
        {l.slice(at + 1)}
      </>
    ) : (
      l
    )
  }
  return (
    <div className="recap-card">
      <span className="recap-card__icon">{icon}</span>
      <div className="recap-card__body" id={id}>
        <p className="recap-card__label">{label}</p>
        <p className="recap-card__lines">
          {lines.filter(Boolean).map((l, i) => (
            <span key={i}>
              {i > 0 && <br />}
              {line(l)}
            </span>
          ))}
        </p>
      </div>
      <button type="button" className="link recap-card__edit" aria-describedby={id} onClick={onEdit} ref={editRef}>
        Modifier<span className="visually-hidden"> {what}</span>
      </button>
    </div>
  )
}
