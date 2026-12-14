import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, Navigate, useNavigate } from 'react-router'
import { ArrowRightIcon, MailIcon, UserIcon } from '../components/icons'
import AddressLookup from '../components/shop/AddressLookup'
import RecapCard from '../components/shop/RecapCard'
import BuyBar from '../components/shop/BuyBar'
import CheckoutSteps from '../components/shop/CheckoutSteps'
import ChoiceCard from '../components/shop/ChoiceCard'
import ErrorSummary from '../components/shop/ErrorSummary'
import Field from '../components/shop/Field'
import OrderSummary from '../components/shop/OrderSummary'
import PageHeader from '../components/shop/PageHeader'
import { useAccount } from '../shop/account'
import { addressComplete, addressNames, addressRules, addressValues, toAddress, type AddressPrefix } from '../shop/address'
import { useCart } from '../shop/cart'
import { DELIVERY, DELIVERY_OFFERED, PAYMENT_OFFERED, STANDARD_ONLY } from '../shop/catalog'
import { email, phone, useErrorSummary, useForm, type Validator } from '../shop/form'
import { formatPrice, localDay } from '../shop/format'
import { mixText } from '../shop/combo'
import { suggestEmail } from '../shop/emailHint'
import { placeOrder } from '../shop/orders'
import './Cart.css'
import './Checkout.css'

type Values = Record<string, string>

const PAY_DELAY_MS = 900 // mock payment round trip

// Step 1 as a conversation (checkoutFlow.ts in WordPress): one question at a time.
const BLOCKS = ['names', 'contact', 'billing', 'delivery'] as const
type Block = (typeof BLOCKS)[number]
const BLOCK_FIELDS: Partial<Record<Block, string[]>> = {
  names: ['billing_firstName', 'billing_lastName'],
  contact: ['email', 'phone'],
}

// The address search is only on screen until an address is chosen (AddressLookup.tsx).
const searchRule = (prefix: AddressPrefix): Validator<Values> => (value, all) =>
  all[`${prefix}_mode`] !== 'search'
    ? null
    : value.trim()
      ? 'Choisissez votre adresse dans la liste, ou saisissez-la à la main.'
      : 'Saisissez votre adresse, puis choisissez-la dans la liste.'

// Commande (WooCommerce's checkout) in three steps on one page: contact and
// billing, delivery, payment. Each step validates before the next opens.
export default function Checkout() {
  const cart = useCart()
  const { user } = useAccount()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [paying, setPaying] = useState(false)
  const [placed, setPlaced] = useState(false)
  const stepRef = useRef<HTMLHeadingElement>(null)

  const rules = useMemo(
    () =>
      ({
        email: email,
        phone: phone,
        ...addressRules<Values>('billing'),
        ...addressRules<Values>('shipping'),
        billing_search: searchRule('billing'),
        shipping_search: searchRule('shipping'),
        sameAddress: (v: string) => (v ? null : 'Indiquez si nous livrons à cette adresse.'),
        terms: (v: string) => (v === 'oui' ? null : 'Acceptez les conditions générales de vente pour commander.'),
      }) as Record<string, Validator<Values>>,
    [],
  )

  const billingSaved = addressValues('billing', user?.billing)
  const shippingSaved = addressValues('shipping', user?.shipping)
  const form = useForm<Values>(
    {
      email: user?.email ?? '',
      phone: user?.billing?.phone ?? '',
      ...billingSaved,
      ...shippingSaved,
      billing_mode: addressComplete('billing', billingSaved) ? 'card' : 'search',
      shipping_mode: addressComplete('shipping', shippingSaved) ? 'card' : 'search',
      billing_search: '',
      shipping_search: '',
      delivery: 'standard',
      // "Livrer à cette adresse ?" has no answer until the customer gives one.
      sameAddress: '',
      note: '',
      // The card by default, or the first method offered when it's hidden.
      payment: PAYMENT_OFFERED[0].id,
      terms: '',
    },
    rules,
  )
  const summary = useErrorSummary(form)
  const v = form.values
  const [emailLeft, setEmailLeft] = useState(false)

  // A name or contact block counts once confirmed; a returning customer's known answers start folded.
  const [confirmed, setConfirmed] = useState<Set<Block>>(
    () => new Set((['names', 'contact'] as const).filter((b) => BLOCK_FIELDS[b]!.every((n) => !rules[n] || !rules[n](form.values[n] ?? '', form.values)))),
  )
  const done = (b: Block) =>
    b === 'billing'
      ? v.billing_mode === 'card'
      : b === 'delivery'
        ? !!v.sameAddress && (v.sameAddress === 'oui' || v.shipping_mode === 'card')
        : confirmed.has(b)
  // The first unanswered block (-1 once all are): it is open; the ones after it wait.
  const frontier = BLOCKS.findIndex((b) => !done(b))
  // An answer moves focus to the next question, or to Continuer once all are answered.
  const [answered, setAnswered] = useState(0)
  useEffect(() => {
    if (!answered) return
    const at = BLOCKS[frontier]
    const target = at ? document.querySelector<HTMLElement>(`[data-block="${at}"] input:not([type="hidden"])`) : document.querySelector<HTMLElement>('.checkout__actions .btn-chip')
    target?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per answer
  }, [answered])
  // A block folding into its card, or opening again, morphs in place (AddressLookup.css); without view
  // transitions it switches in one frame.
  const morph = (change: () => void) =>
    document.startViewTransition ? void document.startViewTransition(() => flushSync(change)) : change()
  const confirm = (b: Block) => {
    const errors = form.validate(BLOCK_FIELDS[b] ?? [])
    if (errors.length) return document.getElementById(errors[0].id)?.focus()
    morph(() => {
      setConfirmed((c) => new Set(c).add(b))
      setAnswered((n) => n + 1)
    })
  }
  const reopen = (b: Block) =>
    morph(() => {
      setConfirmed((c) => {
        const next = new Set(c)
        next.delete(b)
        return next
      })
      setAnswered((n) => n + 1)
    })

  // Once the order is placed the cart is cleared; don't bounce to /panier then.
  if (!cart.items.length && !placed) return <Navigate to="/panier" replace />

  const totals = cart.totals(v.delivery)
  const method = DELIVERY.find((d) => d.id === v.delivery)!
  const otherAddress = v.sameAddress === 'non'
  const addressStep = (prefix: AddressPrefix, withNames: boolean) => [
    `${prefix}_search`,
    ...(v[`${prefix}_mode`] === 'edit' ? addressNames(prefix).filter((n) => withNames || !/_(firstName|lastName)$/.test(n)) : []),
  ]

  // Step 1 holds the contact details and both addresses; step 2 the delivery method.
  const STEP_FIELDS = [
    ['email', 'phone', 'billing_firstName', 'billing_lastName', ...addressStep('billing', false), 'sameAddress', ...(otherAddress ? addressStep('shipping', true) : [])],
    [],
    ['terms'],
  ]
  const emailFix = emailLeft ? suggestEmail(v.email) : null

  const goTo = (n: number) => {
    setStep(n)
    summary.clear()
    // Move focus to the new step's heading so keyboard and screen reader users follow.
    requestAnimationFrame(() => stepRef.current?.focus())
  }

  const submitStep = (e: React.FormEvent) => {
    e.preventDefault()
    if (paying) return
    // Enter in an open name or contact block answers that block only.
    const open = BLOCKS[frontier]
    if (step === 0 && open && BLOCK_FIELDS[open]) return void confirm(open)
    const errors = summary.check(STEP_FIELDS[step])
    if (errors.length) return
    if (step < 2) return goTo(step + 1)

    setPaying(true)
    window.setTimeout(() => {
      const billing = toAddress('billing', v, v.phone.trim())
      const order = placeOrder({
        email: v.email.trim(),
        lines: cart.items.map(({ key, quantity, product, mix }) => ({ id: key, name: product.name, price: product.price, quantity, ...(mix ? { note: mixText(mix) } : {}) })),
        totals,
        coupon: cart.coupon,
        billing,
        shipping: v.delivery !== 'pickup' && otherAddress ? toAddress('shipping', v) : billing,
        delivery: v.delivery,
        payment: v.payment,
        note: v.note.trim() || undefined,
        eta: localDay(v.delivery === 'express' ? 1 : 3),
      })
      setPlaced(true)
      cart.clear()
      navigate(`/commande/recue/${order.id}`, { state: { email: order.email } })
    }, PAY_DELAY_MS)
  }

  const field = (name: string) => form.field(name)
  const clearError = (name: string) => form.setErrors((er) => ({ ...er, [name]: undefined }))

  return (
    <main id="main" className="page checkout">
      <PageHeader crumbs={[{ to: '/panier', label: 'Panier' }, { label: 'Commande' }]} title="Commande" />

      <div className="checkout__layout">
        <div>
          <CheckoutSteps current={step} onGo={goTo} />

          {!user && step === 0 && (
            <p className="notice checkout__login">
              Déjà client ?{' '}
              <Link className="link" to="/mon-compte" state={{ from: '/commande' }}>
                Connectez-vous
              </Link>{' '}
              pour retrouver vos adresses. Sinon, commandez simplement en invité.
            </p>
          )}

          <form id="checkout-form" className="panel checkout__step" onSubmit={submitStep} noValidate>
            {/* Fixed fields drop out of the summary as they are corrected. */}
            <ErrorSummary errors={summary.errors} attempt={summary.attempt} />

            {step === 0 && (
              <>
                <h2 className="panel__title" tabIndex={-1} ref={stepRef}>
                  Vos coordonnées
                </h2>
                <div className="flow">
                  {BLOCKS.map((b, i) => {
                    // Answered blocks stay as cards; the open one shows; the ones after it wait.
                    if (!done(b) && i !== frontier) return null
                    const enter = i === frontier ? ' flow__block--enter' : ''
                    if (b === 'names')
                      return (
                        <section key={b} className={`flow__block${enter}`} data-block={b} aria-labelledby="block-names-title">
                          {done(b) ? (
                            <RecapCard
                              icon={<UserIcon />}
                              label="Commande au nom de"
                              what="le nom"
                              lines={[`${v.billing_firstName} ${v.billing_lastName}`.trim()]}
                              onEdit={() => reopen(b)}
                            />
                          ) : (
                            <>
                              <h3 className="flow__question" id="block-names-title">
                                À quel nom passons-nous la commande ?
                              </h3>
                              <div className="flow__edit">
                                <div className="form-grid form-grid--2">
                                  <Field label="Prénom" autoComplete="section-billing billing given-name" enterKeyHint="next" placeholder="Marie" {...field('billing_firstName')} />
                                  <Field label="Nom" autoComplete="section-billing billing family-name" enterKeyHint="next" placeholder="Tremblay" {...field('billing_lastName')} />
                                </div>
                                <button type="button" className="btn-chip flow__ok" onClick={() => confirm(b)}>
                                  Continuer
                                  <ArrowRightIcon />
                                </button>
                              </div>
                            </>
                          )}
                        </section>
                      )
                    if (b === 'contact')
                      return (
                        <section key={b} className={`flow__block${enter}`} data-block={b} aria-labelledby="block-contact-title">
                          {done(b) ? (
                            <RecapCard icon={<MailIcon />} label="Pour vous joindre" what="le courriel et le téléphone" lines={[v.email, v.phone]} onEdit={() => reopen(b)} />
                          ) : (
                            <>
                              <h3 className="flow__question" id="block-contact-title">
                                Merci{v.billing_firstName.trim() ? ` ${v.billing_firstName.trim()}` : ''} ! Où pouvons-nous vous joindre ?
                              </h3>
                              <p className="flow__why">Votre courriel reçoit la confirmation et le suivi de la commande. Le livreur vous appelle à l’arrivée.</p>
                              <div className="flow__edit">
                                <div className="form-grid form-grid--2">
                        <Field
                          label="Adresse e-mail"
                          type="email"
                          autoComplete="email"
                          inputMode="email"
                          enterKeyHint="next"
                          placeholder="nom@exemple.com"
                          help={
                            emailFix ? (
                              <span aria-live="polite">
                                Vouliez-vous dire{' '}
                                <button
                                  type="button"
                                  className="link email-hint__apply"
                                  onClick={() => {
                                    form.set({ email: emailFix })
                                    form.setErrors((er) => ({ ...er, email: undefined }))
                                    document.getElementById('email')?.focus()
                                  }}
                                >
                                  {emailFix}
                                </button>{' '}
                                ?
                              </span>
                            ) : (
                              'Pour la confirmation et le suivi de la commande.'
                            )
                          }
                          {...field('email')}
                          onBlur={() => {
                            field('email').onBlur()
                            setEmailLeft(true)
                          }}
                        />
                                  <Field label="Téléphone" type="tel" autoComplete="tel" inputMode="tel" enterKeyHint="next" placeholder="514 555-0142" {...field('phone')} />
                                </div>
                                <button type="button" className="btn-chip flow__ok" onClick={() => confirm(b)}>
                                  Continuer
                                  <ArrowRightIcon />
                                </button>
                              </div>
                            </>
                          )}
                        </section>
                      )
                    if (b === 'billing')
                      return (
                        <section key={b} className={`flow__block${enter}`} data-block={b} aria-labelledby="block-billing-title">
                          {!done(b) && (
                            <h3 className="flow__question" id="block-billing-title">
                              Quelle est votre adresse de facturation ?
                            </h3>
                          )}
                          <AddressLookup prefix="billing" values={v} field={field} set={form.set} validate={form.validate} clearError={clearError} onAnswered={() => setAnswered((n) => n + 1)} />
                        </section>
                      )
                    return (
                      <section key={b} className={`flow__block${enter}`} data-block={b}>
                        <fieldset className="field segmented">
                          <legend className="flow__question">Livrer à cette adresse ?</legend>
                          <div className="segmented__options">
                            {[
                              ['oui', 'Oui'],
                              ['non', 'Non'],
                            ].map(([value, label], n) => (
                              <label key={value} className="segmented__option">
                                <input
                                  type="radio"
                                  name="sameAddress"
                                  id={n === 0 ? 'sameAddress' : undefined}
                                  value={value}
                                  checked={v.sameAddress === value}
                                  aria-invalid={form.errors.sameAddress ? true : undefined}
                                  aria-describedby={form.errors.sameAddress ? 'sameAddress-error' : undefined}
                                  onChange={() => {
                                    // The recipient is the customer (name and phone) unless they say otherwise.
                                    const fill = (k: string, from: string) => (v[k] ? {} : { [k]: from })
                                    form.set({
                                      sameAddress: value,
                                      ...(value === 'non' ? { ...fill('shipping_firstName', v.billing_firstName), ...fill('shipping_lastName', v.billing_lastName) } : {}),
                                    })
                                    form.setErrors((er) => ({ ...er, sameAddress: undefined }))
                                  }}
                                />
                                {label}
                              </label>
                            ))}
                          </div>
                          {form.errors.sameAddress && (
                            <p className="field__error" id="sameAddress-error">
                              {form.errors.sameAddress}
                            </p>
                          )}
                        </fieldset>
                        {otherAddress && (
                          <>
                            <h3 className="flow__question">À quelle adresse livrons-nous ?</h3>
                            <AddressLookup
                              prefix="shipping"
                              values={v}
                              field={field}
                              set={form.set}
                              validate={form.validate}
                              clearError={clearError}
                              onAnswered={() => setAnswered((n) => n + 1)}
                              names
                            />
                          </>
                        )}
                      </section>
                    )
                  })}
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <h2 className="panel__title" tabIndex={-1} ref={stepRef}>
                  Livraison
                </h2>
                <fieldset className="checkout__choices">
                  <legend className="form-subhead">{DELIVERY_OFFERED.length === 1 ? 'Votre livraison' : 'Mode de livraison'}</legend>
                  {DELIVERY_OFFERED.map((d) => {
                    const free = d.price === 0 || (d.freeFrom !== undefined && totals.subtotal - totals.discount >= d.freeFrom)
                    const detail = d.freeFrom && !free ? `${d.detail}. Offerte dès ${formatPrice(d.freeFrom)}.` : d.detail
                    // One method: nothing to choose, so a card that says it.
                    if (DELIVERY_OFFERED.length === 1)
                      return (
                        <div key={d.id} className="choice choice--static">
                          <span className="choice__text">
                            <span className="choice__label">{d.label}</span>
                            <span className="choice__detail">{detail}</span>
                          </span>
                          <span className="choice__aside">{free ? 'Offerte' : formatPrice(d.price)}</span>
                        </div>
                      )
                    return (
                      <ChoiceCard
                        key={d.id}
                        name="delivery"
                        value={d.id}
                        checked={v.delivery === d.id}
                        onChange={(id) => form.set({ delivery: id })}
                        label={d.label}
                        detail={detail}
                        aside={free ? 'Offerte' : formatPrice(d.price)}
                      />
                    )
                  })}
                </fieldset>

                <div className="checkout__group">
                  <Field
                    as="textarea"
                    label="Note pour la livraison"
                    optional
                    help="Code de porte, étage, voisin à qui laisser le colis…"
                    rows={3}
                    {...field('note')}
                  />
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="panel__title" tabIndex={-1} ref={stepRef}>
                  Paiement
                </h2>
                <fieldset className="checkout__choices">
                  <legend className="form-subhead">Moyen de paiement</legend>
                  {PAYMENT_OFFERED.map((p) => (
                    <ChoiceCard
                      key={p.id}
                      name="payment"
                      value={p.id}
                      checked={v.payment === p.id}
                      onChange={(id) => form.set({ payment: id })}
                      label={p.label}
                      detail={p.detail}
                    />
                  ))}
                </fieldset>
                {/* TODO: mock; the real payment happens on the provider's page. */}
                <p className="field__help checkout__secure">
                  {v.payment === 'card'
                    ? 'Vous saisirez votre carte sur la page sécurisée de notre prestataire de paiement.'
                    : 'Aucun paiement n’est demandé maintenant.'}{' '}
                  Démonstration : aucun paiement réel n'est effectué.
                </p>
                <div className="field">
                  <label className="check">
                    <input
                      type="checkbox"
                      id="terms"
                      checked={v.terms === 'oui'}
                      onChange={(e) => {
                        form.set({ terms: e.target.checked ? 'oui' : '' })
                        if (e.target.checked) form.setErrors((er) => ({ ...er, terms: undefined }))
                      }}
                      aria-invalid={form.errors.terms ? true : undefined}
                      aria-describedby={form.errors.terms ? 'terms-error' : undefined}
                    />
                    <span>
                      J'accepte les{' '}
                      <Link className="link" to="/cgv" target="_blank">
                        conditions générales de vente<span className="visually-hidden"> (nouvel onglet)</span>
                      </Link>
                      .
                    </span>
                  </label>
                  {form.errors.terms && (
                    <p className="field__error" id="terms-error">
                      {form.errors.terms}
                    </p>
                  )}
                </div>
              </>
            )}

            {/* Step 1's Continuer waits until every question is answered. */}
            <div className="checkout__actions" hidden={step === 0 && frontier !== -1}>
              {step > 0 && (
                <button type="button" className="btn-ghost checkout__back" onClick={() => goTo(step - 1)} disabled={paying}>
                  Retour
                </button>
              )}
              {/* Busy (§16): aria-disabled, never disabled, so focus stays on the button. */}
              <button type="submit" className="btn-chip" aria-disabled={paying || undefined} data-loading={paying ? '' : undefined}>
                {step < 2 ? (
                  <>
                    Continuer
                    <ArrowRightIcon />
                  </>
                ) : paying ? (
                  <>
                    <span className="btn-spinner" aria-hidden="true" />
                    Paiement en cours…
                  </>
                ) : (
                  <>
                    Payer {formatPrice(totals.total)}
                    <ArrowRightIcon />
                  </>
                )}
              </button>
            </div>
            <p className="visually-hidden" aria-live="polite">
              {paying ? 'Paiement en cours, veuillez patienter.' : ''}
            </p>
          </form>
        </div>

        <div className="checkout__aside">
          <OrderSummary
            lines={cart.items.map(({ key, quantity, product, mix }) => ({ id: key, name: product.name, price: product.price, quantity, ...(mix ? { note: mixText(mix) } : {}) }))}
            totals={totals}
            coupon={cart.coupon}
            deliveryLabel={STANDARD_ONLY || step > 0 ? method.label : undefined}
            onApplyCoupon={cart.applyCoupon}
            onRemoveCoupon={cart.removeCoupon}
          >
            <Link className="link checkout__edit" to="/panier">
              Modifier le panier
            </Link>
          </OrderSummary>
        </div>
      </div>

      {/* Phones: the total and the step's action (form="checkout-form", so it submits the step like the in-page button). */}
      <BuyBar
        label="Total"
        price={formatPrice(totals.total)}
        hint={step === 0 && frontier !== -1 ? 'Encore quelques questions' : undefined}
        action={
          step === 0 && frontier !== -1 ? undefined : (
            <button
              type="submit"
              form="checkout-form"
              className="btn-chip buy-bar__action"
              aria-disabled={paying || undefined}
              data-loading={paying ? '' : undefined}
            >
              {paying ? (
                <>
                  <span className="btn-spinner" aria-hidden="true" />
                  Paiement en cours…
                </>
              ) : (
                <>
                  {['Vers la livraison', 'Vers le paiement', 'Payer'][step]}
                  <ArrowRightIcon />
                </>
              )}
            </button>
          )
        }
      />
    </main>
  )
}
