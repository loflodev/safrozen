import { Link } from 'react-router'
import { useCart } from '../../shop/cart'
import { phone, useAdded } from '../../shop/phone'
import { formatPrice } from '../../shop/format'
import { salePercent, type CatalogItem } from '../../shop/catalog'
import { comboAvailable, comboCta, isShowcase, showcaseCombo } from '../../shop/combo'
import { ArrowRightIcon, CheckIcon, PlusIcon } from '../icons'
import ProductArt from './ProductArt'
import './ProductCard.css'

// Shop grid card: field panel, name (the link covers the card), spec line,
// price and a quick add (a combo's is "Composer", to its picker). Out-of-stock items say so and can't be added.
export default function ProductCard({ item, onAdded }: { item: CatalogItem; onAdded?: (item: CatalogItem) => void }) {
  const cart = useCart()
  const { added, flash } = useAdded()
  const soldOut = item.combo ? !comboAvailable(item) : item.stock === 0
  // Showcase only: no price, no link to its page; its button leads to a combo.
  const showcase = isShowcase(item)
  const comboTo = showcase ? showcaseCombo(item) : undefined
  // On sale: a badge on the picture and both prices (a showcase item shows no price, so no badge either).
  const sale = showcase ? null : salePercent(item)
  return (
    <article className={`product-card${showcase ? ' product-card--showcase' : ''}`}>
      <ProductArt item={item} className="product-card__art product-art--lifted" />
      {sale && (
        <p className="sale-badge">
          <span className="visually-hidden">En promotion : </span>−{sale}&nbsp;%
        </p>
      )}
      <div className="product-card__body">
        <h3 className="product-card__name">
          {showcase ? item.name : <Link to={`/produit/${item.slug}`}>{item.name}</Link>}
        </h3>
        <p className="product-card__meta">
          {item.weight} · {item.portions} portions · prêt en {item.ready}
        </p>
        {showcase ? (
          <div className="product-card__buy product-card__buy--showcase">
            {comboTo ? (
              <Link className="btn-chip product-card__combo" to={`/produit/${comboTo.slug}`}>
                {comboCta(comboTo)}
                <ArrowRightIcon />
              </Link>
            ) : (
              <p className="product-card__soldout">Bientôt en combo</p>
            )}
          </div>
        ) : (
        <div className="product-card__buy">
          <p className="price">
            {sale && item.regularPrice ? (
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
          {soldOut ? (
            <p className="product-card__soldout">Bientôt de retour</p>
          ) : item.combo ? (
            <Link className="product-card__add" to={`/produit/${item.slug}`} aria-label={`Composer ${item.name}`}>
              <ArrowRightIcon />
            </Link>
          ) : (
            <button
              type="button"
              className="product-card__add"
              aria-label={`Ajouter ${item.name} au panier`}
              data-added={added || undefined}
              onClick={() => {
                cart.add(item.id)
                onAdded?.(item)
                if (phone()) flash()
              }}
            >
              {added ? <CheckIcon /> : <PlusIcon />}
            </button>
          )}
        </div>
        )}
      </div>
    </article>
  )
}
