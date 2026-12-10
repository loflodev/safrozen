<?php
/**
 * The product "Préparation" field became rich text (ACF wysiwyg, like the description).
 * This turns each product's old one-step-per-line value into a numbered list, so the editor
 * opens on a real list. A value that already holds HTML is left alone; run it as often as you like.
 *
 *   wp eval-file wordpress/scripts/import-prep-html.php
 */

defined( 'ABSPATH' ) || exit;

$done = 0;
foreach ( get_posts( array( 'post_type' => 'product', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids' ) ) as $id ) {
	$raw = (string) get_post_meta( $id, 'preparation', true );
	if ( '' === trim( $raw ) || wp_strip_all_tags( $raw ) !== $raw ) {
		continue;
	}
	$lines = array_values( array_filter( array_map( 'trim', preg_split( '/\R/u', $raw ) ) ) );
	$html  = "<ol>\n" . implode( "\n", array_map( fn( $l ) => '<li>' . esc_html( $l ) . '</li>', $lines ) ) . "\n</ol>";
	update_post_meta( $id, 'preparation', wp_slash( $html ) );
	WP_CLI::log( sprintf( '%d %s: %d étapes', $id, get_the_title( $id ), count( $lines ) ) );
	++$done;
}
WP_CLI::success( $done ? "$done produit(s) passés en liste numérotée." : 'Rien à convertir.' );
