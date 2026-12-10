// Contact page (page-contact.php): Contact Form 7 sends the form; this follows
// its data-status (init, submitting, invalid, failed, spam, sent, resetting…)
// and gives each step its feedback (CLAUDE.md §17): the busy button while it
// sends, the error summary on top when fields need fixing, the error notice in
// view when sending failed, and the thanks panel, in view and focused, once sent.
import '../css/contact.css'
import { guardBusy, setBusy } from './busy'
import { summarize, type Control } from './form'

const section = document.querySelector<HTMLElement>('.contact__form')
const form = section?.querySelector<HTMLFormElement>('form.contact-form')
const submit = form?.querySelector<HTMLButtonElement>('[type="submit"]')

if (section && form && submit) {
  const sent = section.querySelector<HTMLElement>('.contact__sent')
  const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
  let sender = { name: '', email: '' }

  submit.dataset.busy ??= 'Envoi en cours…'
  guardBusy(form)

  // The summary's slot heads the fields.
  const slot = document.createElement('div')
  slot.dataset.errorSummary = ''
  form.querySelector('.form-grid')?.before(slot)

  const invalid = () => [...form.querySelectorAll<Control>('.field__control[aria-invalid="true"]')]
  // A summary line names its field: "Nom complet : ce champ est obligatoire."
  const message = (el: Control) => {
    const tip = el.closest('.wpcf7-form-control-wrap')?.querySelector('.wpcf7-not-valid-tip')?.textContent?.trim() || 'Ce champ est à corriger.'
    const label = form.querySelector(`label[for="${el.id}"]`)?.firstChild?.textContent?.trim()
    return label ? `${label} : ${tip.charAt(0).toLowerCase()}${tip.slice(1)}` : tip
  }

  // CF7 re-checks a field when it changes: fixed ones drop out of the summary.
  const refresh = () => {
    const list = slot.querySelector('ul')
    if (!list) return
    const errors = invalid()
    if (!errors.length) slot.replaceChildren()
    else list.querySelectorAll('a').forEach((a) => a.closest('li')?.toggleAttribute('hidden', !errors.some((el) => `#${el.id}` === a.getAttribute('href'))))
  }
  // Pressing "Envoyer" blurs the last field, which CF7 re-checks at once: its
  // error line goes and the button slides up from under the pointer, so the
  // click is lost. During a press the fields keep their height and the summary
  // waits; both settle once the click has landed.
  const grid = form.querySelector<HTMLElement>('.form-grid')
  let pressed = false
  form.addEventListener('pointerdown', () => {
    pressed = true
    if (grid) grid.style.minHeight = `${grid.offsetHeight}px`
  })
  const release = () => {
    if (!pressed) return
    pressed = false
    setTimeout(() => {
      if (grid) grid.style.minHeight = ''
      refresh()
    })
  }
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
  new MutationObserver(() => !pressed && refresh()).observe(form, { subtree: true, attributeFilter: ['aria-invalid'] })

  const showSent = () => {
    if (!sent) return
    const first = sent.querySelector<HTMLElement>('[data-sent-name]')
    const email = sent.querySelector<HTMLElement>('[data-sent-email]')
    if (first) first.textContent = sender.name.split(/\s+/)[0] ?? ''
    if (email) email.textContent = sender.email
    section.dataset.sent = ''
    sent.hidden = false
    sent.querySelector<HTMLElement>('h3')?.focus({ preventScroll: true })
    sent.scrollIntoView({ block: 'center', behavior: smooth() })
  }

  sent?.querySelector('[data-write-again]')?.addEventListener('click', () => {
    sent.hidden = true
    delete section.dataset.sent
    form.querySelector<HTMLElement>('.field__control')?.focus()
  })

  const step = (from: string | null, status: string) => {
    if (status === 'submitting') {
      const value = (name: string) => form.querySelector<Control>(`[name="${name}"]`)?.value.trim() ?? ''
      sender = { name: value('your-name'), email: value('your-email') }
      setBusy(submit, true)
      return
    }
    // After a send CF7 resets the fields ("resetting", then "sent" again): only the answer to a submit counts.
    if (from !== 'submitting') return
    setBusy(submit, false)
    if (status === 'sent') showSent()
    else if (status === 'invalid') {
      summarize(form, invalid().map((el) => ({ el, message: message(el) })))
    } else {
      slot.replaceChildren()
      form.querySelector('.wpcf7-response-output')?.scrollIntoView({ block: 'nearest', behavior: smooth() })
    }
  }

  // One batch can hold several changes (sent, then resetting): each one's new value is the next one's old value.
  new MutationObserver((changes) =>
    changes.forEach((change, i) => step(change.oldValue, changes[i + 1]?.oldValue ?? form.dataset.status ?? '')),
  ).observe(form, { attributeFilter: ['data-status'], attributeOldValue: true })

  // When the request itself fails (offline, an error page instead of JSON), CF7
  // rejects with no handler and stays "submitting", refusing every retry. Move it
  // to "failed" the way CF7 would, with a notice, so the visitor can send again.
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason as { code?: string } | null
    if (form.dataset.status !== 'submitting') return
    if (!(reason instanceof Response) && !['fetch_error', 'invalid_json'].includes(reason?.code ?? '')) return
    e.preventDefault()
    const text = 'Le message n’a pas pu partir. Vérifiez votre connexion, puis réessayez.'
    const output = form.querySelector('.wpcf7-response-output')
    const said = section.querySelector('.screen-reader-response [role="status"]')
    if (output) output.textContent = text
    if (said) said.textContent = text
    const cf7 = (form as HTMLFormElement & { wpcf7?: { status: string } }).wpcf7
    if (cf7) cf7.status = 'failed'
    form.classList.replace('submitting', 'failed')
    form.setAttribute('data-status', 'failed')
  })

  // Phones: "next" on the keyboard moves through the one-line fields.
  form.querySelectorAll('input.field__control').forEach((el) => el.setAttribute('enterkeyhint', 'next'))

  // The message's length shows only near its limit.
  const textarea = form.querySelector<HTMLTextAreaElement>('textarea.field__control')
  const max = textarea?.maxLength ?? -1
  if (textarea && max > 0) {
    const count = document.createElement('p')
    count.className = 'field__help contact__count'
    count.id = `${textarea.id}-count`
    count.setAttribute('aria-live', 'polite')
    count.hidden = true
    textarea.closest('.field')?.append(count)
    textarea.addEventListener('input', () => {
      const n = textarea.value.length
      count.hidden = n < max * 0.9
      count.textContent = `${n} / ${max} caractères`
    })
  }
}
