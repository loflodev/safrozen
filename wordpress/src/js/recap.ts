/*
 * An answered part of the checkout, folded into a card (CLAUDE.md §17): an
 * icon, a quiet label ("Commande au nom de"), the answer on a few lines and
 * "Modifier", which opens the fields again. Used by the names, the contact
 * details (checkoutFlow.ts) and each address (addressLookup.ts).
 */

let uid = 0

export function recapCard({ icon, label, what, onEdit }: { icon: string; label: string; what: string; onEdit: () => void }) {
  const id = `recap-${++uid}`
  const card = document.createElement('div')
  card.className = 'recap-card'
  card.hidden = true
  const iconBox = document.createElement('span')
  iconBox.className = 'recap-card__icon'
  iconBox.innerHTML = icon
  const body = document.createElement('div')
  body.className = 'recap-card__body'
  body.id = id
  const caption = document.createElement('p')
  caption.className = 'recap-card__label'
  caption.textContent = label
  const lines = document.createElement('p')
  lines.className = 'recap-card__lines'
  body.append(caption, lines)
  const edit = document.createElement('button')
  edit.type = 'button'
  edit.className = 'link recap-card__edit'
  edit.setAttribute('aria-describedby', id)
  const hidden = document.createElement('span')
  hidden.className = 'visually-hidden'
  hidden.textContent = ` ${what}`
  edit.append('Modifier', hidden)
  edit.addEventListener('click', onEdit)
  card.append(iconBox, body, edit)

  return {
    el: card,
    edit,
    /** Writes the answer, one line each (empty lines are left out). A long e-mail may wrap after its "@". */
    set(values: string[]) {
      const line = (l: string) => {
        const at = l.indexOf('@')
        return at > 0 && !l.includes(' ') ? [l.slice(0, at + 1), document.createElement('wbr'), l.slice(at + 1)] : [l]
      }
      lines.replaceChildren(...values.filter(Boolean).flatMap((l, i) => (i ? [document.createElement('br'), ...line(l)] : line(l))))
    },
  }
}
