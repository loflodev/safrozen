import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  FacebookIcon,
  InstagramIcon,
  MailIcon,
  PhoneIcon,
  PinIcon,
  TikTokIcon,
} from '../components/icons'
import ErrorSummary from '../components/shop/ErrorSummary'
import Field from '../components/shop/Field'
import PageHeader from '../components/shop/PageHeader'
import { fieldVars } from '../shop/catalog'
import { PRODUCTS } from '../components/products'
import { email, phone, required, useForm } from '../shop/form'
import './Contact.css'

const SUBJECTS = ['Une commande', 'La livraison', 'Nos produits', 'Trouver un magasin', 'Devenir partenaire', 'Autre chose']
const SEND_MS = 700 // mock round trip
const STORE_LOCATOR = '/points-de-vente'
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// TODO: real contact details and profile URLs (same as the footer).
const ADDRESS = 'Québec, Canada H1L 3A9'
const MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ADDRESS)}`
const SOCIALS = [
  { href: '#', label: 'TikTok', handle: '@legimexpress', Icon: TikTokIcon },
  { href: '#', label: 'Facebook', handle: 'Legim Express', Icon: FacebookIcon },
  { href: '#', label: 'Instagram', handle: '@legimexpress', Icon: InstagramIcon },
]

// Contact (a WordPress page with a form): the store locator first, then the
// shop's details beside the form, then the socials.
// TODO: the form is mocked; nothing is sent.
export default function Contact() {
  const form = useForm(
    { name: '', contact_email: '', contact_phone: '', subject: SUBJECTS[0], message: '' },
    {
      name: required('Saisissez votre nom complet.'),
      contact_email: email,
      contact_phone: (v) => (v.trim() ? phone(v) : null),
      message: (v) => (v.trim().length >= 10 ? null : 'Écrivez votre message (au moins 10 caractères).'),
    },
  )
  const [summary, setSummary] = useState<{ id: string; message: string }[]>([])
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const sentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const sent = sentRef.current
    if (state !== 'sent' || !sent) return
    sent.querySelector('h3')?.focus({ preventScroll: true })
    sent.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [state])
  const chayotte = PRODUCTS.find((p) => p.id === 'chayotte')!

  return (
    <main id="main" className="page contact">
      <PageHeader
        crumbs={[{ label: 'Contact' }]}
        title="Parlons-en"
        lede="Une question sur une commande, la livraison ou nos produits ? Nous répondons en un jour ouvrable."
      />

      <section className="contact-locator" style={fieldVars(chayotte)} aria-labelledby="contact-locator-title">
        <div className="contact-locator__texture" aria-hidden="true" />
        <div className="contact-locator__copy">
          <h2 className="contact-locator__title" id="contact-locator-title">
            Trouvez nos produits près de chez vous
          </h2>
          <p className="contact-locator__text">
            Nos boîtes vous attendent au congélateur de nos épiciers partenaires. Cherchez le magasin le plus proche.
          </p>
          <Link className="btn-chip contact-locator__cta" to={STORE_LOCATOR}>
            Trouver un magasin
            <ArrowRightIcon />
          </Link>
        </div>
        <img
          className="contact-locator__art"
          src="/images/chayotte-box-1280.webp"
          alt=""
          width={1280}
          height={640}
          decoding="async"
        />
      </section>

      <div className="contact__layout">
        <section className="panel contact__info" aria-labelledby="contact-info-title">
          <h2 className="panel__title" id="contact-info-title">
            Nos coordonnées
          </h2>
          <address className="contact__list">
            <a className="contact-row" href="tel:+14389698712">
              <span className="contact-row__icon" aria-hidden="true">
                <PhoneIcon />
              </span>
              <span className="contact-row__text">
                <span className="contact-row__label">Appelez-nous</span>
                <span className="contact-row__value">+1 (438) 969 8712</span>
              </span>
            </a>
            <a className="contact-row" href="mailto:infos@safrozen.com">
              <span className="contact-row__icon" aria-hidden="true">
                <MailIcon />
              </span>
              <span className="contact-row__text">
                <span className="contact-row__label">Écrivez-nous</span>
                <span className="contact-row__value">infos@safrozen.com</span>
              </span>
            </a>
            <a className="contact-row" href={MAPS_URL} target="_blank" rel="noreferrer">
              <span className="contact-row__icon" aria-hidden="true">
                <PinIcon />
              </span>
              <span className="contact-row__text">
                <span className="contact-row__label">
                  Venez nous voir<span className="visually-hidden"> (itinéraire, nouvel onglet)</span>
                </span>
                <span className="contact-row__value">{ADDRESS}</span>
              </span>
            </a>
          </address>
          <p className="contact__hours">
            <ClockIcon />
            Du lundi au vendredi, 9 h à 17 h
          </p>
        </section>

        {state === 'sent' ? (
          <section className="panel contact__form" aria-labelledby="contact-form-title">
            <h2 className="panel__title" id="contact-form-title">
              Envoyez-nous un message
            </h2>
            {/* The thanks takes the fields' place, in view and focused (contact.ts in WordPress). */}
            <div className="contact__sent" ref={sentRef}>
              <span className="contact__sent-icon" aria-hidden="true">
                <CheckIcon width={28} height={28} />
              </span>
              <h3 className="contact__sent-title" tabIndex={-1}>
                Merci, {form.values.name.trim().split(/\s+/)[0]} !
              </h3>
              <p>
                Votre message est bien parti. Nous vous répondons à <strong>{form.values.contact_email}</strong> sous
                peu.
              </p>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  form.set({ message: '' })
                  setState('idle')
                }}
              >
                Nouveau message
              </button>
            </div>
          </section>
        ) : (
          <form
            className="panel contact__form"
            aria-labelledby="contact-form-title"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              if (state === 'sending') return
              const errors = form.validate()
              setSummary(errors)
              setAttempt((n) => n + 1)
              if (errors.length) return
              setState('sending')
              window.setTimeout(() => setState('sent'), SEND_MS)
            }}
          >
            <h2 className="panel__title" id="contact-form-title">
              Envoyez-nous un message
            </h2>
            <ErrorSummary errors={summary.filter((s) => form.errors[s.id as keyof typeof form.errors])} attempt={attempt} />
            <div className="form-grid form-grid--2">
              <Field label="Nom complet" autoComplete="name" placeholder="Marie Tremblay" full {...form.field('name')} />
              <Field
                label="Adresse e-mail"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="nom@exemple.com"
                {...form.field('contact_email')}
              />
              <Field
                label="Téléphone"
                optional
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="438 969-8712"
                {...form.field('contact_phone')}
              />
              <Field as="select" label="Sujet" full {...form.field('subject')}>
                {SUBJECTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Field>
              <Field
                as="textarea"
                label="Message"
                full
                rows={6}
                placeholder="Votre question, un numéro de commande, un produit…"
                {...form.field('message')}
              />
            </div>
            {/* Busy (CLAUDE.md §16): aria-disabled, never disabled, so focus stays on the button. */}
            <button
              type="submit"
              className="btn-chip contact__submit"
              aria-disabled={state === 'sending' || undefined}
              data-loading={state === 'sending' ? '' : undefined}
            >
              {state === 'sending' ? (
                <>
                  <span className="btn-spinner" aria-hidden="true" />
                  Envoi en cours…
                </>
              ) : (
                <>
                  Envoyer le message
                  <ArrowRightIcon />
                </>
              )}
            </button>
            <p className="visually-hidden" aria-live="polite">
              {state === 'sending' ? 'Envoi en cours…' : ''}
            </p>
          </form>
        )}

        <section className="panel contact__social" aria-labelledby="contact-social-title">
          <h2 className="panel__title" id="contact-social-title">
            Suivez-nous
          </h2>
          <ul className="contact__socials">
            {SOCIALS.map(({ href, label, handle, Icon }) => (
              <li key={label}>
                <a className="contact-row" href={href}>
                  <span className="contact-row__icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <span className="contact-row__text">
                    <span className="contact-row__label">{label}</span>
                    <span className="contact-row__value">{handle}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
