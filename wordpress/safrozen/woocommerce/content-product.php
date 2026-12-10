<?php
/**
 * Shop grid card (ProductCard.tsx): field panel, name (the link covers the
 * card), spec line (the product's spec fields as written), price and a quick add (js/cart.ts adds it without leaving
 * the page; the link is the no-JS fallback). Out of stock says so.
 */

defined( 'ABSPATH' ) || exit;

global $product;
if ( ! $product instanceof WC_Product || ! $product->is_visible() ) {
	return;
}

$index = (int) wc_get_loop_prop( 'loop' );
wc_set_loop_prop( 'loop', $index + 1 );
$name = $product->get_name();
// The spec fields as written (weight, then whatever facts the shop puts there).
$meta = safrozen_spec_lines( $product->get_id() );
// Showcase only (safrozen-core/showcase.php): no price, no link to its page; its button leads to a combo.
$showcase = function_exists( 'safrozen_is_showcase' ) && safrozen_is_showcase( $product );
$combo_to = $showcase ? safrozen_showcase_combo( $product ) : null;
// On sale: a badge on the picture and both prices (a showcase product shows no price, so no badge either).
$sale = $showcase ? null : safrozen_sale_percent( $product );
?>
<li style="--i: <?php echo (int) $index; ?>">
	<article class="product-card<?php echo $showcase ? ' product-card--showcase' : ''; ?>">
		<?php echo safrozen_product_art( $product, 'product-card__art product-art--lifted', $index < 3 ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
		<?php if ( $sale ) : ?>
			<p class="sale-badge"><span class="visually-hidden"><?php esc_html_e( 'En promotion :', 'safrozen' ); ?> </span>−<?php echo (int) $sale; ?>&nbsp;%</p>
		<?php endif; ?>
		<div class="product-card__body">
			<h3 class="product-card__name">
				<?php if ( $showcase ) : ?>
					<?php echo esc_html( $name ); ?>
				<?php else : ?>
					<a href="<?php echo esc_url( $product->get_permalink() ); ?>"><?php echo esc_html( $name ); ?></a>
				<?php endif; ?>
			</h3>
			<?php if ( $meta ) : ?>
				<p class="product-card__meta"><?php echo esc_html( implode( ' · ', $meta ) ); ?></p>
			<?php endif; ?>
			<?php if ( $showcase ) : ?>
			<div class="product-card__buy product-card__buy--showcase">
				<?php if ( $combo_to ) : ?>
					<a class="btn-chip product-card__combo" href="<?php echo esc_url( $combo_to->get_permalink() ); ?>">
						<?php echo esc_html( safrozen_combo_cta( $combo_to ) ); ?>
						<?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
					</a>
				<?php else : ?>
					<p class="product-card__soldout"><?php esc_html_e( 'Bientôt en combo', 'safrozen' ); ?></p>
				<?php endif; ?>
			</div>
			<?php else : ?>
			<div class="product-card__buy">
				<?php // On sale, Woo's price HTML: the old price struck through, the new one, and words for screen readers. ?>
				<p class="price"><?php echo $sale ? wp_kses_post( $product->get_price_html() ) : wc_price( wc_get_price_to_display( $product ) ); // phpcs:ignore WordPress.Security.EscapeOutput ?></p>
				<?php if ( ! $product->is_in_stock() ) : ?>
					<p class="product-card__soldout"><?php esc_html_e( 'Bientôt de retour', 'safrozen' ); ?></p>
				<?php elseif ( function_exists( 'safrozen_combo' ) && safrozen_combo( $product ) ) : ?>
					<?php // A combo needs its mix: the button opens its page, where it's composed. ?>
					<a
						class="product-card__add"
						href="<?php echo esc_url( $product->get_permalink() ); ?>"
						aria-label="<?php echo esc_attr( sprintf( /* translators: %s: product name */ __( 'Composer %s', 'safrozen' ), $name ) ); ?>"
					><?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore WordPress.Security.EscapeOutput ?></a>
				<?php elseif ( $product->is_purchasable() ) : ?>
					<a
						class="product-card__add"
						href="<?php echo esc_url( $product->add_to_cart_url() ); ?>"
						rel="nofollow"
						data-add-to-cart="<?php echo (int) $product->get_id(); ?>"
						data-product-name="<?php echo esc_attr( $name ); ?>"
						aria-label="<?php echo esc_attr( sprintf( /* translators: %s: product name */ __( 'Ajouter %s au panier', 'safrozen' ), $name ) ); ?>"
					><?php echo safrozen_icon( 'plus' ); // phpcs:ignore WordPress.Security.EscapeOutput ?></a>
				<?php endif; ?>
			</div>
			<?php endif; ?>
		</div>
	</article>
</li>
