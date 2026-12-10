import type { CSSProperties } from 'react'
import { byId, type CatalogItem } from '../../shop/catalog'
import { flavourName, left, type Mix } from '../../shop/combo'
import QuantityStepper from './QuantityStepper'

// A combo's picker (§18; WordPress: template-parts/product/combo-picker.php): one row
// per flavour (its box on its field, its name, what's left, a 0…n stepper) and the
// count. "+" stops once the boxes add up to the size, or at the flavour's own limit.
export default function ComboPicker({
  item,
  mix,
  onChange,
  demand,
}: {
  item: CatalogItem
  mix: Mix
  onChange: (mix: Mix) => void
  /** Boxes the cart already asks of each flavour. */
  demand: Record<string, number>
}) {
  const combo = item.combo!
  const total = Object.values(mix).reduce((s, n) => s + n, 0)
  const rules = [
    combo.maxEach && `au plus ${combo.maxEach} boîte${combo.maxEach > 1 ? 's' : ''} par saveur`,
    (combo.minKinds ?? 1) > 1 && `au moins ${combo.minKinds} saveurs différentes`,
  ].filter(Boolean)
  return (
    <fieldset className="combo" aria-describedby="combo-count">
      <legend className="combo__title">{combo.size === 3 ? 'Composez votre trio' : `Composez vos ${combo.size} boîtes`}</legend>
      <p className="combo__help">
        Choisissez {combo.size} boîtes parmi nos saveurs, au même prix{rules.length ? ` : ${rules.join(', ')}.` : '.'}
      </p>
      <ul className="combo__list">
        {combo.flavours.map((id) => {
          const flavour = byId(id)
          if (!flavour) return null
          const n = mix[id] ?? 0
          const stockLeft = left(id, demand)
          const max = Math.min(stockLeft, combo.maxEach ?? combo.size, n + combo.size - total)
          const fieldVars = Object.fromEntries(flavour.field.map((c, i) => [`--field-${i}`, c])) as CSSProperties
          return (
            <li key={id} className={`combo__row${stockLeft === 0 ? ' combo__row--out' : ''}`}>
              <span className="combo__art" style={fieldVars} aria-hidden="true">
                <img src={`/images/${flavour.image}-1280.webp`} alt="" loading="lazy" decoding="async" />
              </span>
              <span className="combo__name">
                <label htmlFor={`mix-${id}`}>{flavourName(flavour)}</label>
                {stockLeft === 0 ? <span className="combo__left">Épuisé</span> : stockLeft < 10 && <span className="combo__left">Plus que {stockLeft}</span>}
              </span>
              <QuantityStepper id={`mix-${id}`} label={flavourName(flavour)} value={n} min={0} max={Math.max(n, max)} onChange={(v) => onChange({ ...mix, [id]: v })} />
            </li>
          )
        })}
      </ul>
      <p className="combo__count" id="combo-count" aria-live="polite">
        <strong>{total}</strong> / {combo.size} boîtes choisies
      </p>
    </fieldset>
  )
}
