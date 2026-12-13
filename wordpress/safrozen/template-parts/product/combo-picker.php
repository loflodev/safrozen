<?php
/**
 * A combo's picker on its product page (safrozen-core/combos.php, js/product.ts): one
 * row per flavour (its box on its field, its name, what's left, a 0…n stepper), the
 * count "3 / 3 boîtes" and the combo's rules. The mix ready on arrival is the balanced
 * default; the steppers post as mix[id] so the form works without JS too.
 *
 * @var array $args { @type WC_Product $product, @type array $combo (safrozen_combo()) }
 */

defined( 'ABSPATH' ) || exit;

$product = $args['product'];
$combo   = $args['combo'];
$size    = (int) $combo['size'];
$demand  = safrozen_cart_demand();
$default = safrozen_mix_default( $combo, $demand );
$name    = $product->get_name();
$title   = 3 === $size
	? __( 'Composez votre trio', 'safrozen' )
	/* translators: %d: number of boxes */
	: sprintf( __( 'Composez vos %d boîtes', 'safrozen' ), $size );
$rules = array();
if ( $combo['max_each'] ) {
	/* translators: %d: boxes */
	$rules[] = sprintf( _n( 'au plus %d boîte par saveur', 'au plus %d boîtes par saveur', $combo['max_each'], 'safrozen' ), $combo['max_each'] );
}
if ( $combo['min_kinds'] > 1 ) {
	/* translators: %d: flavours */
	$rules[] = sprintf( __( 'au moins %d saveurs différentes', 'safrozen' ), $combo['min_kinds'] );
}
?>
<fieldset class="combo" aria-describedby="combo-count">
	<legend class="combo__title"><?php echo esc_html( $title ); ?></legend>
	<p class="combo__help">
		<?php
		/* translators: %d: number of boxes */
		echo esc_html( sprintf( __( 'Choisissez %d boîtes parmi nos saveurs, au même prix', 'safrozen' ), $size ) );
		echo $rules ? esc_html( ' : ' . implode( ', ', $rules ) . '.' ) : '.';
		?>
	</p>
	<ul class="combo__list">
		<?php foreach ( $combo['flavours'] as $fid => $flavour ) : ?>
			<?php
			$left  = max( 0, safrozen_flavour_stock( $flavour ) - ( $demand[ $fid ] ?? 0 ) );
			$max   = min( $left, $combo['max_each'] ?: $size, $size );
			$value = min( (int) ( $default[ $fid ] ?? 0 ), $max );
			$label = safrozen_flavour_name( $flavour );
			$input = 'mix-' . (int) $fid;
			?>
			<li class="combo__row<?php echo 0 === $max ? ' combo__row--out' : ''; ?>">
				<span class="combo__art" style="<?php echo esc_attr( safrozen_field_style( safrozen_product_look( $fid ) ) ); ?>" aria-hidden="true">
					<?php echo $flavour->get_image_id() ? wp_get_attachment_image( $flavour->get_image_id(), 'thumbnail', false, array( 'alt' => '', 'sizes' => '56px', 'loading' => 'lazy', 'decoding' => 'async' ) ) : ''; ?>
				</span>
				<span class="combo__name">
					<label for="<?php echo esc_attr( $input ); ?>"><?php echo esc_html( $label ); ?></label>
					<?php if ( 0 === $left ) : ?>
						<span class="combo__left"><?php esc_html_e( 'Épuisé', 'safrozen' ); ?></span>
					<?php elseif ( $left < 10 && PHP_INT_MAX !== $left ) : ?>
						<?php /* translators: %d: boxes left */ ?>
						<span class="combo__left"><?php echo esc_html( sprintf( __( 'Plus que %d', 'safrozen' ), $left ) ); ?></span>
					<?php endif; ?>
				</span>
				<div class="stepper">
					<button type="button" class="stepper__btn" data-step="-1"<?php disabled( $value <= 0 ); ?> aria-label="<?php echo esc_attr( sprintf( /* translators: %s: flavour */ __( 'Retirer un, %s', 'safrozen' ), $label ) ); ?>"><?php echo safrozen_icon( 'minus' ); // phpcs:ignore WordPress.Security.EscapeOutput ?></button>
					<input id="<?php echo esc_attr( $input ); ?>" class="stepper__input" type="number" name="mix[<?php echo (int) $fid; ?>]" inputmode="numeric" min="0" max="<?php echo (int) $max; ?>" value="<?php echo (int) $value; ?>" autocomplete="off"<?php disabled( 0 === $max ); ?>>
					<button type="button" class="stepper__btn" data-step="1"<?php disabled( $value >= $max ); ?> aria-label="<?php echo esc_attr( sprintf( /* translators: %s: flavour */ __( 'Ajouter un, %s', 'safrozen' ), $label ) ); ?>"><?php echo safrozen_icon( 'plus' ); // phpcs:ignore WordPress.Security.EscapeOutput ?></button>
				</div>
			</li>
		<?php endforeach; ?>
	</ul>
	<p class="combo__count" id="combo-count" aria-live="polite">
		<?php
		/* translators: 1: boxes chosen, 2: boxes in the combo */
		printf( esc_html__( '%1$s / %2$d boîtes choisies', 'safrozen' ), '<strong data-combo-count>' . (int) array_sum( $default ) . '</strong>', $size );
		?>
	</p>
</fieldset>
