import { PROVINCES } from '../../shop/address'
import Field from './Field'

type FieldProps = { id: string; name: string; value: string; error?: string; onChange: React.ChangeEventHandler<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>; onBlur: () => void }

// Name and postal address fields, prefixed (billing_, shipping_) like
// WooCommerce's, with the right autocomplete tokens for each section.
export default function AddressFields({
  prefix,
  field,
  section,
  names = true,
}: {
  prefix: 'billing' | 'shipping'
  field: (name: string) => FieldProps
  section: 'billing' | 'shipping'
  /** The name fields too (the checkout asks the billing name with the contact details). */
  names?: boolean
}) {
  const ac = (token: string) => `section-${section} ${section} ${token}`
  const f = (n: string) => field(`${prefix}_${n}`)
  return (
    <div className="form-grid form-grid--2">
      {names && (
        <>
          <Field label="Prénom" autoComplete={ac('given-name')} placeholder="Marie" {...f('firstName')} />
          <Field label="Nom" autoComplete={ac('family-name')} placeholder="Tremblay" {...f('lastName')} />
        </>
      )}
      <Field label="Adresse" full autoComplete={ac('address-line1')} placeholder="4520, boulevard Saint-Laurent" {...f('address1')} />
      <Field label="Appartement, bureau" optional full autoComplete={ac('address-line2')} placeholder="App. 3" {...f('address2')} />
      <Field label="Ville" autoComplete={ac('address-level2')} placeholder="Montréal" {...f('city')} />
      <Field as="select" label="Province" autoComplete={ac('address-level1')} {...f('province')}>
        {PROVINCES.map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </Field>
      <Field
        label="Code postal"
        autoComplete={ac('postal-code')}
        autoCapitalize="characters"
        placeholder="H2T 1R2"
        help="Par exemple H2T 1R2"
        {...f('postcode')}
      />
    </div>
  )
}
