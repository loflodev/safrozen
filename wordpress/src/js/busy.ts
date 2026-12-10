/*
 * The busy state of a submit button (CLAUDE.md §16): while a request runs, the
 * button keeps its width and full contrast, shows a spinning ring and its
 * data-busy label ("Envoi en cours…"), and a polite live region says that label
 * once. It is aria-disabled, never disabled, so keyboard focus stays on it;
 * guardBusy() swallows the clicks and submits that would send twice.
 */

const SPINNER = '<span class="btn-spinner" aria-hidden="true"></span>'

// The original markup of each busy button, put back when it is done.
const idle = new WeakMap<HTMLButtonElement, string>()

function liveRegion(button: HTMLButtonElement) {
  let live = button.nextElementSibling as HTMLElement | null
  if (!live?.matches('[data-busy-live]')) {
    live = document.createElement('p')
    live.className = 'visually-hidden'
    live.setAttribute('aria-live', 'polite')
    live.dataset.busyLive = ''
    button.after(live)
  }
  return live
}

export function setBusy(button: HTMLButtonElement, busy: boolean, label = button.dataset.busy ?? 'Envoi en cours…') {
  if (busy === button.hasAttribute('data-loading')) return
  const live = liveRegion(button)
  if (busy) {
    idle.set(button, button.innerHTML)
    button.style.minWidth = `${button.getBoundingClientRect().width}px`
    button.innerHTML = SPINNER
    button.append(label)
    button.setAttribute('aria-disabled', 'true')
    button.dataset.loading = ''
    live.textContent = label
  } else {
    button.innerHTML = idle.get(button) ?? button.innerHTML
    button.style.minWidth = ''
    button.removeAttribute('aria-disabled')
    delete button.dataset.loading
    live.textContent = ''
  }
}

/** Ignores clicks and submits while the form's submit button is busy. */
export function guardBusy(form: HTMLFormElement) {
  const stop = (e: Event) => {
    if (!form.querySelector('[data-loading]')) return
    if (e.type === 'click' && !(e.target as HTMLElement).closest('[data-loading]')) return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  form.addEventListener('click', stop, true)
  form.addEventListener('submit', stop, true)
}
