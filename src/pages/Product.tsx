import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowRightIcon, StarIcon, TruckIcon } from '../components/icons'
import BuyBar from '../components/shop/BuyBar'
import ComboPicker from '../components/shop/ComboPicker'
import { Crumbs } from '../components/shop/PageHeader'
import ProductArt from '../components/shop/ProductArt'
import ProductCard from '../components/shop/ProductCard'
import QuantityStepper from '../components/shop/QuantityStepper'
import { bySlug, CATALOG, CATEGORIES } from '../shop/catalog'
import { MAX_QTY, useCart } from '../shop/cart'
import { comboAvailable, comboCta, defaultMix, demand, flavourName, isShowcase, mixError, showcaseCombo, type Mix } from '../shop/combo'
import { formatPrice, titleParts } from '../shop/format'
import { phone } from '../shop/phone'
import NotFound from './NotFound'
import './Product.css'

// Single product (WooCommerce's product page): art left, buy box right
// (7:5 from 900px), details as disclosures, then related products.
export default function ProductRoute() {
  const { slug = '' } = useParams()
  // Keyed by slug, so moving between products starts fresh (quantity 1).
  return <Product key={slug} slug={slug} />
}

function Product({ slug }: { slug: string }) {
  const item = bySlug(slug)
  const cart = useCart()
  const [qty, setQty] = useState(1)
  const [mix, setMix] = useState<Mix>(() => (item?.combo ? defaultMix(item, demand(cart.lines)) : {}))
  const [comboError, setComboError] = useState<string | null>(null)
  const navigate = useNavigate()

  if (!item) return <NotFound />

  // A combo sells from its flavours: available while they can fill it, composed in its picker.
  const combo = item.combo
  const cartDemand = demand(cart.lines)
  const soldOut = combo ? !comboAvailable(item) : item.stock === 0
  // Showcase only: not sold alone, no price; a combo panel instead of the add form.
  const showcase = isShowcase(item)
  const comboTo = showcase ? showcaseCombo(item) : undefined
  const max = Math.min(MAX_QTY, item.stock)
  const inCart = cart.lines.filter((l) => l.id === item.id).reduce((n, l) => n + l.quantity, 0)
  const boxes = Object.values(mix).reduce((s, n) => s + n, 0)
  const kinds = Object.values(mix).filter((n) => n > 0).length
  const missing = combo ? combo.size - boxes : 0
  const ready = !combo || (missing === 0 && kinds >= (combo.minKinds ?? 1))
  const title = titleParts(item.name)
  const category = CATEGORIES.find((c) => c.id === item.category)!
  const related = CATALOG.filter((p) => p.id !== item.id).slice(0, 3)
  // Phones go on to the cart once it's added (§18); desktop stays, with the toast.
  const add = () => {
    if (!ready) return
    if (combo) {
      const chosen = Object.fromEntries(Object.entries(mix).filter(([, n]) => n > 0))
      const error = mixError(item, chosen, 1, cartDemand)
      setComboError(error)
      if (error) return
      cart.add(item.id, 1, chosen)
    } else cart.add(item.id, qty)
    if (phone()) navigate('/panier')
  }

  return (
    <main id="main" className="page product">
      <div className="product__top">
        {/* Its own grid item: above the art under 900px, atop the buy column from 900px. */}
        <Crumbs
          className="product__crumbs"
          crumbs={[
            { to: '/boutique', label: 'Boutique' },
            { to: `/boutique?categorie=${category.id}`, label: category.label },
            { label: item.name },
          ]}
        />
        {/* The picture and its facts in one card: the field on the left, the facts stacked on the right. */}
        <div className="product__media product__media--specs">
          <ProductArt item={item} size={2048} eager className="product__art product-art--lifted" />
          <dl className="product__specs">
            <div>
              <dt>Poids</dt>
              <dd>{item.weight}</dd>
            </div>
            <div>
              <dt>Portions</dt>
              <dd>{item.portions}</dd>
            </div>
            <div>
              <dt>Prêt en</dt>
              <dd>{item.ready}</dd>
            </div>
          </dl>
        </div>

        <div className="product__info">
          {/* The brand in Aclonica on its own line, still inside the <h1> ("Legim Express au Lalo" for readers and search). */}
          <header className="page-header">
            <h1 className="product__title">
              {title.brand && <span className="product__brand">{title.brand}</span>}{' '}
              <span className="product__name">{title.rest}</span>
            </h1>
          </header>

          {/* Name, rating and price read as one group; the description follows. */}
          {/* TODO: real rating once reviews are collected (same as the landing's). */}
          <Link className="product__rating" to="/#avis">
            <span className="product__stars" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((s) => (
                <StarIcon key={s} />
              ))}
            </span>
            4,9 / 5 · 120 avis
          </Link>

          {!showcase && (
            <p className="price product__price">
              {item.regularPrice && item.regularPrice > item.price ? (
                <>
                  <del>
                    <span className="visually-hidden">Le prix initial était : </span>
                    {formatPrice(item.regularPrice)}
                  </del>
                  <ins>
                    <span className="visually-hidden">Le prix actuel est : </span>
                    {formatPrice(item.price)}
                  </ins>
                </>
              ) : (
                formatPrice(item.price)
              )}
            </p>
          )}

          <p className="product__short">{item.short}</p>

          {!combo && item.contents && (
            <div className="product__contents">
              <h2 className="product__subhead">Dans le pack</h2>
              <ul>
                {item.contents.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {showcase ? (
            <div className="product__showcase">
              <h2 className="product__showcase-title">Offert dans nos combos</h2>
              {comboTo ? (
                <>
                  <p>Composez votre trio avec {flavourName(item)} et nos autres saveurs, au même prix.</p>
                  <Link className="btn-chip" to={`/produit/${comboTo.slug}`}>
                    {comboCta(comboTo, true)}
                    <ArrowRightIcon />
                  </Link>
                </>
              ) : (
                <p>Bientôt dans un combo. Revenez nous voir !</p>
              )}
            </div>
          ) : (
          <div className="product__buy">
            {soldOut ? (
              <p className="notice">Bientôt de retour. Cette boîte est en rupture de stock pour l'instant.</p>
            ) : (
              <>
                {combo ? (
                  <ComboPicker
                    item={item}
                    mix={mix}
                    demand={cartDemand}
                    onChange={(next) => {
                      setMix(next)
                      setComboError(null)
                    }}
                  />
                ) : (
                  <QuantityStepper id="qty" label={item.name} value={qty} max={max} onChange={setQty} />
                )}
                <button type="button" className="btn-chip product__add" onClick={add} aria-disabled={!ready || undefined}>
                  Ajouter au panier
                  <ArrowRightIcon />
                </button>
                {comboError && (
                  <p className="field__error" role="alert">
                    {comboError}
                  </p>
                )}
              </>
            )}
          </div>
          )}
          {!showcase && (
          <p className="product__stock">
            {soldOut || combo ? '' : item.stock < 10 ? `Plus que ${item.stock} en stock. ` : 'En stock. '}
            {inCart > 0 && (
              <>
                {inCart} dans votre panier ·{' '}
                <Link className="link" to="/panier">
                  Voir le panier
                </Link>
              </>
            )}
          </p>
          )}

          <p className="product__delivery tint">
            <TruckIcon />
            <span>
              Livraison offerte dès 60 $ dans le Grand Montréal.{' '}
              <Link className="link" to="/livraison">
                Délais et zones
              </Link>
            </span>
          </p>
        </div>
      </div>

      <section className="product__details" aria-label="Détails du produit">
        <details open>
          <summary>Description</summary>
          <p>{item.description}</p>
        </details>
        <details>
          <summary>Ingrédients</summary>
          <p>{item.ingredients}</p>
        </details>
        <details>
          <summary>Préparation</summary>
          <ol>
            {item.preparation.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </details>
        <details>
          <summary>Allergènes et conservation</summary>
          <p>{item.allergens}</p>
          <p>Se garde 3 mois au congélateur, à −18 °C. Ne pas recongeler après décongélation.</p>
        </details>
      </section>

      <section className="product__related" aria-labelledby="related-title">
        <div className="section__head">
          <h2 className="section__title" id="related-title">
            Vous aimerez aussi
          </h2>
        </div>
        <ul className="product-grid">
          {related.map((p, i) => (
            <li key={p.id} style={{ '--i': i } as React.CSSProperties}>
              <ProductCard item={p} />
            </li>
          ))}
        </ul>
      </section>

      {!soldOut && !showcase && (
        <BuyBar
          label={item.name}
          price={formatPrice(item.price * (combo ? 1 : qty))}
          hint={missing > 0 ? `Encore ${missing} boîte${missing > 1 ? 's' : ''} à choisir` : combo && !ready ? `Choisissez au moins ${combo.minKinds} saveurs` : undefined}
          action={
            ready ? (
              <button type="button" className="btn-chip buy-bar__action" onClick={add}>
                Ajouter au panier
              </button>
            ) : undefined
          }
        />
      )}
    </main>
  )
}
