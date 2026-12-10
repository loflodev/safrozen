import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRightIcon, TrashIcon } from '../components/icons'
import EmptyState from '../components/shop/EmptyState'
import BuyBar from '../components/shop/BuyBar'
import OrderSummary from '../components/shop/OrderSummary'
import { STANDARD_ONLY } from '../shop/catalog'
import PageHeader from '../components/shop/PageHeader'
import ProductArt from '../components/shop/ProductArt'
import QuantityStepper from '../components/shop/QuantityStepper'
import { lineMax, useCart } from '../shop/cart'
import { mixText, type Mix } from '../shop/combo'
import { formatPrice, plural } from '../shop/format'
import './Cart.css'

// Panier (WooCommerce's cart): lines 7 / summary 5 from 900px. Removing a
// line can be undone; on phones the total and the CTA stay in a bottom bar.
export default function Cart() {
  const cart = useCart()
  // Standard only: the delivery price is known before the address.
  const totals = cart.totals(STANDARD_ONLY ? 'standard' : undefined)
  // The undo puts the line back as it was, a combo's mix included.
  const [removed, setRemoved] = useState<{ id: string; quantity: number; name: string; mix?: Mix } | null>(null)

  const remove = (key: string, id: string, quantity: number, name: string, mix?: Mix) => {
    cart.remove(key)
    setRemoved({ id, quantity, name, mix })
  }

  const header = (
    <PageHeader
      crumbs={[{ label: 'Panier' }]}
      title="Votre panier"
      lede={totals.count ? `${plural(totals.count, 'article')}, prêts à partir au froid.` : undefined}
    />
  )

  if (!cart.items.length) {
    return (
      <main id="main" className="page cart">
        {header}
        <p className="visually-hidden" aria-live="polite">
          {removed ? `${removed.name} retiré du panier.` : ''}
        </p>
        <EmptyState
          title="Votre panier est vide"
          action={
            <div className="cart__empty-actions">
              {removed && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    cart.add(removed.id, removed.quantity, removed.mix)
                    setRemoved(null)
                  }}
                >
                  Annuler le retrait
                </button>
              )}
              <Link className="btn-chip" to="/boutique">
                Voir la boutique
                <ArrowRightIcon />
              </Link>
            </div>
          }
        >
          <p>Nos produits sont prêts en 20 minutes. Commencez par le lalo, notre plus demandé.</p>
        </EmptyState>
      </main>
    )
  }

  return (
    <main id="main" className="page cart">
      {header}
      <div className="cart__layout">
        <section className="panel cart__lines" aria-labelledby="cart-lines-title">
          <h2 className="visually-hidden" id="cart-lines-title">
            Articles
          </h2>
          <div aria-live="polite">
            {removed && (
              <p className="notice cart__undo">
                <span>{removed.name} retiré du panier.</span>
                <button
                  type="button"
                  className="link cart__undo-btn"
                  onClick={() => {
                    cart.add(removed.id, removed.quantity, removed.mix)
                    setRemoved(null)
                  }}
                >
                  Annuler
                </button>
              </p>
            )}
          </div>
          <ul>
            {cart.items.map((line) => {
              const { key, id, quantity, product, mix } = line
              return (
              <li key={key} className="cart__line">
                <ProductArt item={product} className="cart__art" />
                <div className="cart__info">
                  <Link className="cart__name" to={`/produit/${product.slug}`}>
                    {product.name}
                  </Link>
                  <p className="cart__meta">
                    {/* A combo says what's in it ("2 × Lalo, 1 × Chayotte") before its price. */}
                    {mix ? mixText(mix) : product.weight} · {formatPrice(product.price)} l'unité
                  </p>
                  <div className="cart__controls">
                    <QuantityStepper
                      id={`qty-${key}`}
                      label={product.name}
                      value={quantity}
                      max={lineMax(cart.lines, line)}
                      onChange={(n) => cart.setQuantity(key, n)}
                    />
                    <button type="button" className="cart__remove" onClick={() => remove(key, id, quantity, product.name, mix)}>
                      <TrashIcon />
                      Retirer<span className="visually-hidden"> {product.name}</span>
                    </button>
                  </div>
                </div>
                <p className="cart__total">{formatPrice(product.price * quantity)}</p>
              </li>
              )
            })}
          </ul>
          <Link className="link cart__continue" to="/boutique">
            Continuer mes achats
          </Link>
        </section>

        <div className="cart__aside">
          <OrderSummary
            totals={totals}
            deliveryLabel={STANDARD_ONLY ? 'Livraison standard' : undefined}
            coupon={cart.coupon}
            onApplyCoupon={cart.applyCoupon}
            onRemoveCoupon={cart.removeCoupon}
          >
            <Link className="btn-chip cart__checkout" to="/commande">
              Passer la commande
              <ArrowRightIcon />
            </Link>
            <p className="field__help cart__reassure">Paiement sécurisé · Livraison offerte dès 60 $</p>
          </OrderSummary>
        </div>
      </div>

      {/* Under 900px the bar's "Commander" is the one checkout button. */}
      <BuyBar
        label="Total estimé"
        price={formatPrice(totals.total)}
        action={
          <Link className="btn-chip buy-bar__action" to="/commande">
            Commander
          </Link>
        }
      />
    </main>
  )
}
