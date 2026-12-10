<?php
/**
 * Combo products (CLAUDE.md §18): any product can be a pack the customer composes.
 *
 * Set on the product (Produits › modifier › "Ce produit est un combo"): an exact
 * number of boxes, the flavours (single products) to choose from, and optional
 * criteria (at most N of one flavour, at least N different flavours). The price is
 * the product's own. A combo has no stock: it sells from its flavours'.
 *
 *   cart line   one combo, its mix in the cart item data (safrozen_mix: {flavour id: n});
 *               identical mixes merge, different ones are separate lines
 *   stock       a flavour's demand is its own lines plus every combo's mix × quantity;
 *               adding, quantity limits and the checkout all check it against its stock
 *   order       a line "Trio Économique" with "Composition : 2 × Lalo, 1 × Chayotte";
 *               paying lowers each flavour (order note), cancelling or a restocked
 *               refund puts them back
 */

defined( 'ABSPATH' ) || exit;

/* --- What a combo is -------------------------------------------------------------------------- */

/**
 * The combo set on a product, or null for a normal product.
 *
 * @return array{size: int, flavours: WC_Product[], max_each: int, min_kinds: int}|null
 */
function safrozen_combo( $product ): ?array {
	static $cache = array();
	$id = $product instanceof WC_Product ? $product->get_id() : (int) $product;
	if ( ! $id ) {
		return null;
	}
	if ( array_key_exists( $id, $cache ) ) {
		return $cache[ $id ];
	}
	$size = (int) get_post_meta( $id, 'combo_size', true );
	if ( ! get_post_meta( $id, 'combo_enabled', true ) || $size < 1 ) {
		return $cache[ $id ] = null;
	}
	$flavours = array();
	foreach ( (array) get_post_meta( $id, 'combo_flavours', true ) as $flavour_id ) {
		$flavour = wc_get_product( (int) $flavour_id );
		// A flavour is a plain product; a combo can't be made of combos.
		if ( $flavour && $flavour->get_id() !== $id && ! get_post_meta( $flavour->get_id(), 'combo_enabled', true ) && 'publish' === $flavour->get_status() ) {
			$flavours[ $flavour->get_id() ] = $flavour;
		}
	}
	if ( ! $flavours ) {
		return $cache[ $id ] = null;
	}
	return $cache[ $id ] = array(
		'size'      => $size,
		'flavours'  => $flavours,
		'max_each'  => max( 0, (int) get_post_meta( $id, 'combo_max_each', true ) ),
		'min_kinds' => max( 1, (int) get_post_meta( $id, 'combo_min_kinds', true ) ),
	);
}

/** A flavour's boxes in stock (very large when its stock isn't tracked, or backorders are allowed). */
function safrozen_flavour_stock( WC_Product $flavour ): int {
	if ( ! $flavour->is_in_stock() ) {
		return 0;
	}
	return $flavour->managing_stock() && ! $flavour->backorders_allowed() ? max( 0, (int) $flavour->get_stock_quantity() ) : PHP_INT_MAX;
}

/** A flavour's short name for a mix ("Legim Express au Lalo" → "Lalo"). */
function safrozen_flavour_name( WC_Product $flavour ): string {
	$name = trim( preg_replace( '/^Legim Express\s*[-–—]?\s*/u', '', wp_strip_all_tags( $flavour->get_name() ) ) );
	$name = preg_replace( '/^(au|aux|à la|à l[’\']|à)\s*/iu', '', $name );
	return $name ? mb_strtoupper( mb_substr( $name, 0, 1 ) ) . mb_substr( $name, 1 ) : wp_strip_all_tags( $flavour->get_name() );
}

/** "2 × Lalo, 1 × Chayotte", in the combo's flavour order. */
function safrozen_mix_text( array $mix, ?array $combo = null ): string {
	$parts = array();
	foreach ( $mix as $id => $n ) {
		$flavour = $combo['flavours'][ $id ] ?? wc_get_product( (int) $id );
		if ( $flavour && $n > 0 ) {
			$parts[] = sprintf( '%d × %s', $n, safrozen_flavour_name( $flavour ) );
		}
	}
	return implode( ', ', $parts );
}

/** A mix as sent (form or Store API): only this combo's flavours, whole positive numbers, in its order. */
function safrozen_mix_clean( $raw, array $combo ): array {
	$mix = array();
	foreach ( $combo['flavours'] as $id => $flavour ) {
		$n = is_array( $raw ) ? absint( $raw[ $id ] ?? $raw[ (string) $id ] ?? 0 ) : 0;
		if ( $n > 0 ) {
			$mix[ $id ] = $n;
		}
	}
	return $mix;
}

/* --- Stock: what the cart asks of each flavour ------------------------------------------------- */

/**
 * Boxes asked of each flavour by the cart: single lines plus every combo's mix × quantity.
 * $skip leaves one line out (the one being added or resized).
 *
 * @return array<int, int> flavour id => boxes
 */
function safrozen_cart_demand( ?string $skip = null ): array {
	$demand = array();
	if ( ! WC()->cart ) {
		return $demand;
	}
	foreach ( WC()->cart->get_cart() as $key => $item ) {
		if ( $key === $skip ) {
			continue;
		}
		$qty = (int) $item['quantity'];
		if ( ! empty( $item['safrozen_mix'] ) ) {
			foreach ( $item['safrozen_mix'] as $id => $n ) {
				$demand[ (int) $id ] = ( $demand[ (int) $id ] ?? 0 ) + (int) $n * $qty;
			}
		} else {
			$id            = (int) ( $item['variation_id'] ?: $item['product_id'] );
			$demand[ $id ] = ( $demand[ $id ] ?? 0 ) + $qty;
		}
	}
	return $demand;
}

/**
 * The mix ready when a combo's page opens: the boxes shared out evenly, the extra ones to
 * the flavours with the most left, within the criteria and what's left after the cart.
 * Empty when the flavours can't fill it.
 */
function safrozen_mix_default( array $combo, ?array $demand = null ): array {
	$demand = $demand ?? safrozen_cart_demand();
	$left   = array();
	foreach ( $combo['flavours'] as $id => $flavour ) {
		$left[ $id ] = max( 0, safrozen_flavour_stock( $flavour ) - ( $demand[ $id ] ?? 0 ) );
		if ( $combo['max_each'] ) {
			$left[ $id ] = min( $left[ $id ], $combo['max_each'] );
		}
	}
	$mix  = array_fill_keys( array_keys( $left ), 0 );
	$need = $combo['size'];
	// One box at a time to the flavour with the fewest chosen so far (ties: the most left).
	while ( $need > 0 ) {
		$open = array_filter( array_keys( $left ), fn( $id ) => $mix[ $id ] < $left[ $id ] );
		if ( ! $open ) {
			return array();
		}
		usort( $open, fn( $a, $b ) => $mix[ $a ] <=> $mix[ $b ] ?: $left[ $b ] <=> $left[ $a ] );
		++$mix[ $open[0] ];
		--$need;
	}
	$mix = array_filter( $mix );
	return count( $mix ) >= $combo['min_kinds'] ? $mix : array();
}

/** Can the flavours fill one more of this combo, after what the cart already asks? */
function safrozen_combo_available( array $combo, ?array $demand = null ): bool {
	return (bool) safrozen_mix_default( $combo, $demand ?? array() );
}

/**
 * What's wrong with adding $qty of this mix to the cart (null when nothing is).
 * $demand is the cart without this line.
 */
function safrozen_mix_error( WC_Product $product, array $combo, array $mix, int $qty, array $demand ): ?string {
	$total = array_sum( $mix );
	$name  = wp_strip_all_tags( $product->get_name() );
	if ( $total !== $combo['size'] ) {
		/* translators: 1: number of boxes, 2: product */
		return sprintf( __( 'Choisissez exactement %1$d boîtes pour %2$s.', 'safrozen-core' ), $combo['size'], $name );
	}
	if ( count( $mix ) < $combo['min_kinds'] ) {
		/* translators: 1: number of flavours, 2: product */
		return sprintf( __( 'Choisissez au moins %1$d saveurs différentes pour %2$s.', 'safrozen-core' ), $combo['min_kinds'], $name );
	}
	foreach ( $mix as $id => $n ) {
		$flavour = $combo['flavours'][ $id ];
		if ( $combo['max_each'] && $n > $combo['max_each'] ) {
			/* translators: 1: number of boxes, 2: flavour, 3: product */
			return sprintf( __( 'Pas plus de %1$d × %2$s dans %3$s.', 'safrozen-core' ), $combo['max_each'], safrozen_flavour_name( $flavour ), $name );
		}
		$left = safrozen_flavour_stock( $flavour ) - ( $demand[ $id ] ?? 0 );
		if ( $n * $qty > $left ) {
			return $left > 0
				/* translators: 1: boxes left, 2: flavour */
				? sprintf( __( 'Il ne reste que %1$d %2$s (votre panier compris).', 'safrozen-core' ), $left, wp_strip_all_tags( $flavour->get_name() ) )
				/* translators: %s: flavour */
				: sprintf( __( '%s est épuisé pour l’instant.', 'safrozen-core' ), wp_strip_all_tags( $flavour->get_name() ) );
		}
	}
	return null;
}

/* --- The product itself ------------------------------------------------------------------------ */

// A combo is in stock while its flavours can fill one; the shop, the Featured block and the Store API read this.
add_filter(
	'woocommerce_product_is_in_stock',
	function ( $in_stock, $product ) {
		$combo = safrozen_combo( $product );
		return $combo ? safrozen_combo_available( $combo ) : $in_stock;
	},
	10,
	2
);

// Saving a combo turns its own stock off (the flavours supply it) and keeps it purchasable.
add_action(
	'acf/save_post',
	function ( $post_id ) {
		if ( 'product' !== get_post_type( $post_id ) || ! get_post_meta( $post_id, 'combo_enabled', true ) ) {
			return;
		}
		$product = wc_get_product( $post_id );
		if ( $product && ( $product->get_manage_stock() || 'instock' !== $product->get_stock_status( 'edit' ) ) ) {
			$product->set_manage_stock( false );
			$product->set_stock_status( 'instock' );
			$product->save();
		}
	},
	20
);

/* --- Adding to the cart ------------------------------------------------------------------------ */

/** The mix posted by the product page's form (mix[23]=2), without JS. */
function safrozen_posted_mix(): ?array {
	// phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce's add-to-cart handler, read like its quantity.
	return isset( $_POST['mix'] ) && is_array( $_POST['mix'] ) ? wp_unslash( $_POST['mix'] ) : null;
}

// The Store API (the theme's cart.ts) sends the mix as "mix": {id: n}.
add_filter(
	'woocommerce_store_api_add_to_cart_data',
	function ( array $data, $request ) {
		$combo = safrozen_combo( (int) $data['id'] );
		if ( $combo ) {
			$raw  = $request instanceof WP_REST_Request ? $request->get_param( 'mix' ) : null;
			$mix  = is_array( $raw ) ? safrozen_mix_clean( $raw, $combo ) : safrozen_mix_default( $combo );
			$data['cart_item_data']['safrozen_mix'] = $mix;
		}
		return $data;
	},
	10,
	2
);

// Both ways in (Store API, classic form): a combo line always carries its mix; a quick add gets the default.
add_filter(
	'woocommerce_add_cart_item_data',
	function ( array $data, $product_id ) {
		$combo = safrozen_combo( (int) $product_id );
		if ( $combo && empty( $data['safrozen_mix'] ) ) {
			$posted               = safrozen_posted_mix();
			$data['safrozen_mix'] = null !== $posted ? safrozen_mix_clean( $posted, $combo ) : safrozen_mix_default( $combo );
		}
		return $data;
	},
	10,
	2
);

// The mix (or a single flavour) must fit what's left of each flavour, the cart included.
add_filter(
	'woocommerce_add_to_cart_validation',
	function ( $passed, $product_id, $quantity, $variation_id = 0, $variations = array(), $cart_item_data = array() ) {
		if ( ! $passed ) {
			return $passed;
		}
		$product = wc_get_product( $variation_id ?: $product_id );
		if ( ! $product ) {
			return $passed;
		}
		$combo  = safrozen_combo( $product );
		$demand = safrozen_cart_demand();
		if ( $combo ) {
			$raw   = $cart_item_data['safrozen_mix'] ?? safrozen_posted_mix();
			$mix   = null !== $raw ? safrozen_mix_clean( $raw, $combo ) : safrozen_mix_default( $combo, $demand );
			$error = safrozen_mix_error( $product, $combo, $mix, max( 1, (int) $quantity ), $demand );
		} else {
			// A single flavour also counts the boxes combos already take from it.
			$left  = safrozen_flavour_stock( $product ) - ( $demand[ $product->get_id() ] ?? 0 );
			$error = $product->managing_stock() && ! $product->backorders_allowed() && (int) $quantity > $left
				/* translators: 1: boxes left, 2: product */
				? sprintf( __( 'Il ne reste que %1$d %2$s (votre panier compris).', 'safrozen-core' ), max( 0, $left ), wp_strip_all_tags( $product->get_name() ) )
				: null;
		}
		if ( $error ) {
			wc_add_notice( $error, 'error' );
			return false;
		}
		return true;
	},
	10,
	6
);

// Quantity limits (the mini-cart and cart steppers): a combo line can grow while its flavours allow it,
// a flavour's line while the combos leave it room.
add_filter(
	'woocommerce_store_api_product_quantity_maximum',
	function ( $max, $product, $cart_item = null ) {
		if ( ! is_array( $cart_item ) || ! WC()->cart ) {
			return $max;
		}
		$demand = safrozen_cart_demand( $cart_item['key'] ?? null );
		if ( ! empty( $cart_item['safrozen_mix'] ) ) {
			$combo = safrozen_combo( $product );
			if ( ! $combo ) {
				return $max;
			}
			foreach ( $cart_item['safrozen_mix'] as $id => $n ) {
				$flavour = $combo['flavours'][ $id ] ?? null;
				if ( $flavour && $n > 0 ) {
					$max = min( $max, intdiv( max( 0, safrozen_flavour_stock( $flavour ) - ( $demand[ $id ] ?? 0 ) ), (int) $n ) );
				}
			}
			return max( 1, $max );
		}
		if ( $product instanceof WC_Product && $product->managing_stock() && ! $product->backorders_allowed() ) {
			return max( 1, min( $max, safrozen_flavour_stock( $product ) - ( $demand[ $product->get_id() ] ?? 0 ) ) );
		}
		return $max;
	},
	10,
	3
);

// The cart page and the checkout check every flavour again (stock can drop between adding and paying).
add_action(
	'woocommerce_check_cart_items',
	function () {
		$demand = safrozen_cart_demand();
		foreach ( $demand as $id => $boxes ) {
			$flavour = wc_get_product( $id );
			if ( ! $flavour || safrozen_combo( $flavour ) || ! $flavour->managing_stock() || $flavour->backorders_allowed() ) {
				continue;
			}
			$stock = safrozen_flavour_stock( $flavour );
			if ( $boxes > $stock ) {
				wc_add_notice(
					/* translators: 1: boxes in stock, 2: flavour, 3: boxes in the cart */
					sprintf( __( 'Il ne reste que %1$d %2$s, et votre panier en demande %3$d (combos compris). Ajustez votre panier pour commander.', 'safrozen-core' ), $stock, wp_strip_all_tags( $flavour->get_name() ), $boxes ),
					'error'
				);
			}
		}
	}
);

/* --- Showing the mix ---------------------------------------------------------------------------- */

// "Composition : 2 × Lalo, 1 × Chayotte" under the line: mini-cart (Store API item_data), cart, checkout.
add_filter(
	'woocommerce_get_item_data',
	function ( array $data, array $item ) {
		if ( ! empty( $item['safrozen_mix'] ) ) {
			$data[] = array(
				'key'   => __( 'Composition', 'safrozen-core' ),
				'value' => safrozen_mix_text( $item['safrozen_mix'], safrozen_combo( $item['product_id'] ) ),
			);
		}
		return $data;
	},
	10,
	2
);

// The order keeps it: shown (order page, e-mails, admin) and for the stock (hidden).
add_action(
	'woocommerce_checkout_create_order_line_item',
	function ( $item, $key, $values ) {
		if ( empty( $values['safrozen_mix'] ) ) {
			return;
		}
		$item->add_meta_data( __( 'Composition', 'safrozen-core' ), safrozen_mix_text( $values['safrozen_mix'], safrozen_combo( $values['product_id'] ) ), true );
		$item->add_meta_data( '_safrozen_mix', array_map( 'intval', $values['safrozen_mix'] ), true );
	},
	10,
	3
);

/* --- The order's stock --------------------------------------------------------------------------- */

/**
 * Moves the flavours of every combo line by $sign (−1 sells, +1 returns) and notes it on the order.
 * Each line remembers how many combos it has taken (_safrozen_mix_taken), so a step is never
 * applied twice. $only limits it to some lines (a refund), with how many to return.
 */
function safrozen_order_mix_stock( WC_Order $order, int $sign, array $only = array() ): void {
	$changes = array();
	$notes   = array();
	foreach ( $order->get_items() as $item_id => $item ) {
		$mix = $item->get_meta( '_safrozen_mix' );
		if ( ! is_array( $mix ) || ! $mix ) {
			continue;
		}
		$taken = (int) $item->get_meta( '_safrozen_mix_taken' );
		if ( $sign < 0 ) {
			$count = (int) $item->get_quantity() - $taken;
		} else {
			$count = $only ? min( $taken, (int) ( $only[ $item_id ] ?? 0 ) ) : $taken;
		}
		if ( $count <= 0 ) {
			continue;
		}
		foreach ( $mix as $id => $n ) {
			$flavour = wc_get_product( (int) $id );
			if ( ! $flavour || ! $flavour->managing_stock() ) {
				continue;
			}
			$before = (int) $flavour->get_stock_quantity();
			$after  = wc_update_product_stock( $flavour, (int) $n * $count, $sign < 0 ? 'decrease' : 'increase' );
			$notes[]   = sprintf( '%s %d → %d', safrozen_flavour_name( $flavour ), $before, (int) $after );
			$changes[] = array(
				'product' => $flavour,
				'from'    => $before,
				'to'      => (int) $after,
			);
		}
		$item->update_meta_data( '_safrozen_mix_taken', $taken - $sign * $count );
		$item->save();
	}
	if ( $notes ) {
		$order->add_order_note(
			( $sign < 0 ? __( 'Stock des saveurs (combos) diminué : ', 'safrozen-core' ) : __( 'Stock des saveurs (combos) rétabli : ', 'safrozen-core' ) ) . implode( ', ', $notes )
		);
		// Low and out of stock e-mails, as for any product.
		if ( $sign < 0 && function_exists( 'wc_trigger_stock_change_notifications' ) ) {
			wc_trigger_stock_change_notifications( $order, $changes );
		}
	}
}

// WooCommerce lowers its own items when an order is paid or put on hold, then this action runs.
add_action( 'woocommerce_reduce_order_stock', fn( $order ) => safrozen_order_mix_stock( $order, -1 ) );

// A cancelled order (or one sent back to pending) gives its boxes back.
add_action( 'woocommerce_restore_order_stock', fn( $order ) => safrozen_order_mix_stock( $order, 1 ) );

// A refund with "Remettre en stock les articles remboursés" (admin, REST API or code) gives back its combos' boxes.
add_action(
	'woocommerce_refund_created',
	function ( $refund_id, $args ) {
		if ( empty( $args['restock_items'] ) || empty( $args['line_items'] ) ) {
			return;
		}
		$refund = wc_get_order( $refund_id );
		$order  = $refund ? wc_get_order( $refund->get_parent_id() ) : null;
		if ( ! $order ) {
			return;
		}
		$only = array();
		foreach ( $args['line_items'] as $item_id => $line ) {
			$qty = (int) ( $line['qty'] ?? 0 );
			if ( $qty > 0 ) {
				$only[ (int) $item_id ] = $qty;
			}
		}
		if ( $only ) {
			safrozen_order_mix_stock( $order, 1, $only );
		}
	},
	10,
	2
);
