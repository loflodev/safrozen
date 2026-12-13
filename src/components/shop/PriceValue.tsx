import { formatPrice } from '../../shop/format'
import type { CatalogItem } from '../../shop/catalog'

// A product's price inside a `.price`: on sale, the struck regular price then the sale price (CLAUDE.md §16), each
// named for screen readers as WooCommerce does; otherwise the price alone.
export default function PriceValue({ item }: { item: Pick<CatalogItem, 'price' | 'regularPrice'> }) {
  if (!item.regularPrice || item.regularPrice <= item.price) return <>{formatPrice(item.price)}</>
  return (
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
  )
}
