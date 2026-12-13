<?php
/**
 * Featured (CLAUDE.md §11): best sellers as split rows, each its product's
 * field panel with the box beside the copy. Name, sentence (the product's
 * short description), specs and price all come from the WooCommerce product.
 * The products are the last two starred ★ in Produits (inc/featured.php);
 * with none starred, the block's "Produits" field.
 *
 * @var array $block
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'wc_get_product' ) ) {
	return;
}

$starred  = safrozen_home_featured_ids();
$products = array_filter(
	$starred
		? array_map( 'wc_get_product', $starred )
		: array_map( fn( $p ) => $p instanceof WP_Post ? wc_get_product( $p ) : null, (array) safrozen_field( 'products', false, array() ) )
);
?>
<section id="<?php echo esc_attr( safrozen_block_id( $block, 'produits' ) ); ?>" class="section featured" data-reveal-on aria-labelledby="featured-title">
	<div class="section__head">
		<h2 class="section__title featured__title" id="featured-title"><?php echo esc_html( safrozen_field( 'title' ) ); ?></h2>
	</div>

	<ul class="featured__list swipe-row" data-swipe aria-label="<?php echo esc_attr( safrozen_field( 'title' ) ); ?>">
		<?php
		foreach ( array_values( $products ) as $i => $product ) :
			$id   = $product->get_id();
			$name = $product->get_name();
			// The picture's frame, measured: 71vw in the phones' swipe row, 87vw to 899px, then 48vw up to 661px. A pack
			// photo is contained in its 4:3 frame (narrower), a 2:1 box covers it (drawn 1.5× wide), as in
			// safrozen_product_art().
			$meta  = wp_get_attachment_metadata( $product->get_image_id() );
			$ratio = empty( $meta['height'] ) ? 4 / 3 : $meta['width'] / $meta['height'];
			$scale = 'photo' === safrozen_product_look( $id )['kind'] ? min( 1, 0.75 * $ratio ) : max( 1, 0.75 * $ratio );
			$sizes = sprintf( '(min-width: 1380px) %1$dpx, (min-width: 900px) %2$.1Fvw, (min-width: 600px) %3$.1Fvw, %4$.1Fvw', 661 * $scale, 48 * $scale, 87 * $scale, 71 * $scale );
			?>
			<li class="featured__row" data-reveal-on style="--i: <?php echo (int) $i; ?>">
				<?php // The frame carries the white stroke and the lift; the panel inside it clips for the circle entrance. ?>
				<div class="featured__frame">
					<div class="featured__panel" style="<?php echo esc_attr( safrozen_field_style( safrozen_product_look( $id ) ) ); ?>">
						<div class="featured__texture" aria-hidden="true"></div>
						<?php // A pack photo is shown whole; a box is cropped 4:3 from its 2:1 canvas. ?>
						<div class="featured__pic featured__pic--<?php echo esc_attr( safrozen_product_look( $id )['kind'] ); ?>">
							<?php
							echo wp_get_attachment_image(
								$product->get_image_id(),
								'full',
								false,
								array(
									/* translators: %s: product name */
									'alt'      => sprintf( __( 'La boîte %s', 'safrozen' ), $name ),
									'sizes'    => $sizes,
									'loading'  => 'lazy',
									'decoding' => 'async',
								)
							);
							?>
						</div>
					</div>
				</div>
				<div class="featured__copy">
					<?php
					// Showcase only (safrozen-core/showcase.php): no price, no link to its page; the button leads to a combo.
					$showcase = function_exists( 'safrozen_is_showcase' ) && safrozen_is_showcase( $product );
					$combo_to = $showcase ? safrozen_showcase_combo( $product ) : null;
					?>
					<h3 class="featured__line featured__name" style="--j: 0">
						<?php if ( $showcase ) : ?>
							<?php echo esc_html( $name ); ?>
						<?php else : ?>
							<a class="featured__link" href="<?php echo esc_url( $product->get_permalink() ); ?>"><?php echo esc_html( $name ); ?></a>
						<?php endif; ?>
					</h3>
					<p class="featured__line featured__text" style="--j: 1"><?php echo esc_html( wp_strip_all_tags( $product->get_short_description() ) ); ?></p>
					<?php $specs = safrozen_product_specs( $id ); ?>
					<?php if ( $specs ) : ?>
						<dl class="featured__line featured__specs" style="--j: 2">
							<?php foreach ( $specs as $label => $value ) : ?>
								<div>
									<dt><?php echo esc_html( $label ); ?></dt>
									<dd><?php echo esc_html( $value ); ?></dd>
								</div>
							<?php endforeach; ?>
						</dl>
					<?php endif; ?>
					<div class="featured__line featured__buy" style="--j: 3">
						<?php if ( ! $showcase ) : ?>
							<p class="featured__price"><?php echo wp_kses_post( wc_price( wc_get_price_to_display( $product ) ) ); ?></p>
						<?php endif; ?>
						<?php $combo = function_exists( 'safrozen_combo' ) ? safrozen_combo( $product ) : null; ?>
						<?php if ( $showcase ) : ?>
							<?php if ( $combo_to ) : ?>
								<a class="btn-chip" href="<?php echo esc_url( $combo_to->get_permalink() ); ?>">
									<?php echo esc_html( safrozen_combo_cta( $combo_to ) ); ?>
									<?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore ?>
								</a>
							<?php endif; ?>
						<?php elseif ( $combo && $product->is_in_stock() ) : ?>
							<?php // A combo needs its mix: the button opens its page, where it's composed. ?>
							<a class="btn-chip" href="<?php echo esc_url( $product->get_permalink() ); ?>">
								<?php echo esc_html( 3 === $combo['size'] ? __( 'Composer mon trio', 'safrozen' ) : sprintf( /* translators: %d: boxes */ __( 'Composer mes %d boîtes', 'safrozen' ), $combo['size'] ) ); ?>
								<?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore ?>
							</a>
						<?php elseif ( $product->is_purchasable() && $product->is_in_stock() ) : ?>
							<?php // Adds without leaving the page (js/cart.ts), and on phones goes on to the cart (data-cart-url); without JS, WooCommerce's own add-to-cart URL. ?>
							<a class="btn-chip" href="<?php echo esc_url( $product->add_to_cart_url() ); ?>" rel="nofollow" data-add-to-cart="<?php echo (int) $id; ?>" data-product-name="<?php echo esc_attr( $name ); ?>" data-cart-url="<?php echo esc_url( wc_get_cart_url() ); ?>">
								<?php esc_html_e( 'Ajouter au panier', 'safrozen' ); ?>
								<?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore ?>
							</a>
						<?php else : ?>
							<a class="btn-ghost" href="<?php echo esc_url( $product->get_permalink() ); ?>"><?php esc_html_e( 'Épuisé', 'safrozen' ); ?></a>
						<?php endif; ?>
					</div>
				</div>
			</li>
		<?php endforeach; ?>
	</ul>
</section>
