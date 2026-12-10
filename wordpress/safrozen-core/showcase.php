<?php
/**
 * Showcase-only products (CLAUDE.md §18): a product with "Vitrine seulement (vendu en combo)" stays in
 * the shop, its page and the home blocks, but it's never sold on its own: no price, no way to add it
 * (the form, ?add-to-cart=, the Store API), and its card and page lead to a combo instead.
 * The combos still draw on its stock (combos.php reads and updates stock, never "purchasable").
 *
 * @package safrozen-core
 */

defined( 'ABSPATH' ) || exit;

/** Is this product shown but not sold alone? Never for a combo. */
function safrozen_is_showcase( $product ): bool {
	static $cache = array();
	$id = $product instanceof WC_Product ? $product->get_id() : (int) $product;
	if ( ! $id ) {
		return false;
	}
	if ( ! array_key_exists( $id, $cache ) ) {
		$cache[ $id ] = (bool) get_post_meta( $id, 'showcase_only', true ) && ! get_post_meta( $id, 'combo_enabled', true );
	}
	return $cache[ $id ];
}

/** The combo a showcase product leads to: one that offers it, available ones first, then the smallest (the Trio). */
function safrozen_showcase_combo( $product ): ?WC_Product {
	$id = $product instanceof WC_Product ? $product->get_id() : (int) $product;
	$best = null;
	$rank = null;
	foreach ( get_posts( array( 'post_type' => 'product', 'post_status' => 'publish', 'numberposts' => -1, 'fields' => 'ids', 'meta_key' => 'combo_enabled', 'meta_value' => '1' ) ) as $combo_id ) { // phpcs:ignore WordPress.DB.SlowDBQuery
		$combo = safrozen_combo( $combo_id );
		if ( ! $combo || ! isset( $combo['flavours'][ $id ] ) ) {
			continue;
		}
		$r = array( safrozen_combo_available( $combo ) ? 0 : 1, $combo['size'] );
		if ( null === $rank || $r < $rank ) {
			$rank = $r;
			$best = wc_get_product( $combo_id );
		}
	}
	return $best ?: null;
}

/** "Composer un trio" / "Composer un pack de 6" (first person on the product page: "Composer mon trio"). */
function safrozen_combo_cta( WC_Product $combo, bool $mine = false ): string {
	$size = (int) ( safrozen_combo( $combo )['size'] ?? 0 );
	if ( 3 === $size ) {
		return $mine ? __( 'Composer mon trio', 'safrozen-core' ) : __( 'Composer un trio', 'safrozen-core' );
	}
	/* translators: %d: boxes in the combo */
	return sprintf( $mine ? __( 'Composer mon pack de %d', 'safrozen-core' ) : __( 'Composer un pack de %d', 'safrozen-core' ), $size );
}

// Not sold alone: WooCommerce itself then refuses the form, ?add-to-cart= and the Store API, and drops a
// line already in a cart (with its own notice). The admin keeps the product as it is (orders, lists).
add_filter(
	'woocommerce_is_purchasable',
	function ( $purchasable, $product ) {
		if ( is_admin() && ! wp_doing_ajax() ) {
			return $purchasable;
		}
		return $purchasable && ! safrozen_is_showcase( $product );
	},
	10,
	2
);

// No price on the shop side (the admin list keeps it).
add_filter(
	'woocommerce_get_price_html',
	function ( $html, $product ) {
		if ( is_admin() && ! wp_doing_ajax() ) {
			return $html;
		}
		return safrozen_is_showcase( $product ) ? '' : $html;
	},
	10,
	2
);
