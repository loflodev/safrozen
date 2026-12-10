import { Link } from 'react-router'
import { useCart } from '../../shop/cart'
import { phone, useAdded } from '../../shop/phone'
import { formatPrice } from '../../shop/format'
import type { CatalogItem } from '../../shop/catalog'
import { comboAvailable } from '../../shop/combo'
import { ArrowRightIcon, CheckIcon, PlusIcon } from '../icons'
import ProductArt from './ProductArt'
import './ProductCard.css'

// Shop grid card: field panel, name (the link covers the card), spec line,
// price and a quick add (a combo's is "Composer", to its picker). Out-of-stock items say so and can't be added.
export default function ProductCard({ item, onAdded }: { item: CatalogItem; onAdded?: (item: CatalogItem) => void }) {
  const cart = useCart()
  const { added, flash } = useAdded()
  const soldOut = item.combo ? !comboAvailable(item) : item.stock === 0
  return (
    <article className="product-card">
      <ProductArt item={item} className="product-card__art product-art--lifted" />
      <div className="product-card__body">
        <h3 className="product-card__name">
          <Link to={`/produit/${item.slug}`}>{item.name}</Link>
        </h3>
        <p className="product-card__meta">
          {item.weight} · {item.portions} portions · prêt en {item.ready}
        </p>
        <div className="product-card__buy">
          <p className="price">{formatPrice(item.price)}</p>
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
      </div>
    </article>
  )
}
