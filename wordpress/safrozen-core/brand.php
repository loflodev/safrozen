<?php
/**
 * The brand in product titles (CLAUDE.md §18): every product title starts with "Legim Express".
 * The product page sets it apart as an Aclonica line inside the <h1> (safrozen_product_title_parts()),
 * so the stored title stays the full name for the cart, orders, e-mails, Rank Math and the Store API.
 *
 * - Any save without it (edit screen, Quick Edit, REST, import) gets it back in front.
 * - The edit screen shows it as a locked chip before the title field, which holds only the rest.
 *
 * @package safrozen-core
 */

defined( 'ABSPATH' ) || exit;

const SAFROZEN_BRAND = 'Legim Express';

/** "au Lalo" → "Legim Express au Lalo"; a title already starting with the brand is kept as typed. */
function safrozen_brand_title( string $title ): string {
	$title = trim( $title );
	if ( '' === $title ) {
		return $title;
	}
	if ( 0 === stripos( $title, SAFROZEN_BRAND ) ) {
		$rest = ltrim( substr( $title, strlen( SAFROZEN_BRAND ) ) );
		return SAFROZEN_BRAND . ( '' === $rest ? '' : ' ' . $rest );
	}
	return SAFROZEN_BRAND . ' ' . $title;
}

add_filter(
	'wp_insert_post_data',
	function ( $data ) {
		if ( 'product' === ( $data['post_type'] ?? '' ) && 'auto-draft' !== ( $data['post_status'] ?? '' ) ) {
			$title = safrozen_brand_title( wp_unslash( (string) $data['post_title'] ) );
			if ( '' !== $title ) {
				$data['post_title'] = wp_slash( $title );
			}
		}
		return $data;
	}
);

// The product edit screen: "Legim Express" as a locked chip, the field holding only the rest.
add_action(
	'admin_footer',
	function () {
		$screen = get_current_screen();
		if ( ! $screen || 'product' !== $screen->post_type || 'post' !== $screen->base ) {
			return;
		}
		?>
		<style>
			#titlewrap.sf-brand { display: flex; align-items: stretch; }
			#titlewrap.sf-brand .sf-brand__chip { display: flex; align-items: center; padding: 0 10px; border: 1px solid #8c8f94; border-right: 0; border-radius: 4px 0 0 4px; background: #f0f0f1; color: #50575e; font-size: 1.7em; white-space: nowrap; }
			#titlewrap.sf-brand #title { flex: 1; border-radius: 0 4px 4px 0; }
			#titlewrap.sf-brand #title-prompt-text { display: none; }
		</style>
		<script>
		( function () {
			var brand = <?php echo wp_json_encode( SAFROZEN_BRAND ); ?>;
			var wrap = document.getElementById( 'titlewrap' );
			var input = document.getElementById( 'title' );
			var form = document.getElementById( 'post' );
			if ( ! wrap || ! input || ! form ) return;
			var chip = document.createElement( 'span' );
			chip.className = 'sf-brand__chip';
			chip.id = 'sf-brand-chip';
			chip.textContent = brand;
			wrap.classList.add( 'sf-brand' );
			wrap.insertBefore( chip, input );
			input.setAttribute( 'aria-describedby', 'sf-brand-chip' );
			input.placeholder = 'au Lalo';
			if ( input.value.toLowerCase().indexOf( brand.toLowerCase() ) === 0 ) {
				input.value = input.value.slice( brand.length ).replace( /^\s+/, '' );
			}
			// The full title is what's saved (and what Woo, Rank Math and the cart use): a hidden
			// post_title follows the field, so a submit that ACF holds back for its check (and
			// sends again) never changes what's typed. Autosave reads #title; the server adds the brand.
			var full = document.createElement( 'input' );
			full.type = 'hidden';
			full.name = 'post_title';
			input.removeAttribute( 'name' );
			input.insertAdjacentElement( 'afterend', full );
			var sync = function () {
				var rest = input.value.trim();
				full.value = rest ? brand + ' ' + rest : '';
			};
			sync();
			input.addEventListener( 'input', sync );
			form.addEventListener( 'submit', sync, true );
		} )();
		</script>
		<?php
	}
);
