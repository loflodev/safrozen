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

// The flavours' slugs differ by site: "legim-au-lalo" on Local, "legim-express-au-lalo" on staging and
// production (their titles carried the brand when they were made).
$flavours = array();
foreach ( array( 'au-lalo', 'a-l-aubergine', 'a-la-chayotte' ) as $name ) {
	$post = get_page_by_path( "legim-$name", OBJECT, 'product' ) ?: get_page_by_path( "legim-express-$name", OBJECT, 'product' );
	if ( ! $post ) {
		WP_CLI::error( "The flavour \"legim-$name\" (or \"legim-express-$name\") is missing." );
	}
	$flavours[] = $post->ID;
}

// Each pack by its slugs on the different sites (the 6-pack is "legim-expres-la-boite-essentielle", one "s", on
// staging and production, "pack-decouverte" on older copies).
$combos = array(
	3 => array( 'legim-express-trio-economique' ),
	6 => array( 'legim-express-la-boite-essentielle', 'legim-expres-la-boite-essentielle', 'pack-decouverte' ), // La Boîte Essentielle (Pack 6)
);
foreach ( $combos as $size => $slugs ) {
	$post = null;
	foreach ( $slugs as $slug ) {
		$post = $post ?: get_page_by_path( $slug, OBJECT, 'product' );
	}
	if ( ! $post ) {
		WP_CLI::warning( 'No product "' . implode( '" or "', $slugs ) . '": skipped.' );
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
