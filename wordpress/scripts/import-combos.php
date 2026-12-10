<?php
/**
 * Turns the two packs into combos (safrozen-core/combos.php), once per site. Safe to re-run.
 * After this, combos are managed in the admin: Produits › modifier › "Ce produit est un combo".
 *
 *   Trio Économique              exactly 3 boxes, any mix of the three flavours
 *   La Boîte Essentielle (Pack 6) exactly 6 boxes, any mix of the three flavours
 *
 * Their own stock is switched off: they sell from the flavours' stock from now on.
 *
 * Run: wp eval-file wordpress/scripts/import-combos.php
 */

defined( 'ABSPATH' ) || exit;

$flavours = array();
foreach ( array( 'legim-au-lalo', 'legim-a-l-aubergine', 'legim-a-la-chayotte' ) as $slug ) {
	$post = get_page_by_path( $slug, OBJECT, 'product' );
	if ( ! $post ) {
		WP_CLI::error( "The flavour \"$slug\" is missing." );
	}
	$flavours[] = $post->ID;
}

$combos = array(
	'legim-express-trio-economique' => 3,
	'pack-decouverte'               => 6, // La Boîte Essentielle (Pack 6)
);
foreach ( $combos as $slug => $size ) {
	$post = get_page_by_path( $slug, OBJECT, 'product' );
	if ( ! $post ) {
		WP_CLI::warning( "No product \"$slug\": skipped." );
		continue;
	}
	// Through ACF, so the admin shows the values in its fields.
	update_field( 'field_sf_product_combo_enabled', 1, $post->ID );
	update_field( 'field_sf_product_combo_size', $size, $post->ID );
	update_field( 'field_sf_product_combo_flavours', $flavours, $post->ID );
	update_field( 'field_sf_product_combo_max_each', '', $post->ID );
	update_field( 'field_sf_product_combo_min_kinds', '', $post->ID );

	$product = wc_get_product( $post->ID );
	$product->set_manage_stock( false );
	$product->set_stock_status( 'instock' );
	$product->save();
	WP_CLI::log( sprintf( '%s → combo of %d (own stock off)', $product->get_name(), $size ) );
}
WP_CLI::success( 'Combos ready. Check each flavour’s stock: the packs now sell from it.' );
