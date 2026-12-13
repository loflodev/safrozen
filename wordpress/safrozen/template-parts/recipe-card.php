<?php
/**
 * A recipe card (landing section, the recipes archive, a recipe's "other
 * recipes"): picture tile, title (its link covers the card), excerpt, then
 * date · reading time.
 *
 * @var array $args { post: WP_Post, heading: int, sizes: string }
 */

defined( 'ABSPATH' ) || exit;

$recipe  = $args['post'];
$heading = 'h' . ( (int) ( $args['heading'] ?? 3 ) );
$read    = safrozen_reading_time( $recipe );
// The dish is contained in the tile, so it shows as wide as the tile is tall. Measured in the grid (the archive and
// a recipe's "other recipes"): 61vw on phones, 34vw to 1099px, then 22.5vw up to its 304px cap. The landing passes
// its own (lead and rows).
$sizes = $args['sizes'] ?? '(min-width: 1360px) 304px, (min-width: 1100px) 22.5vw, (min-width: 600px) 34vw, 61vw';
?>
<article class="recipe__card">
	<div class="recipe__tile">
		<?php
		echo get_the_post_thumbnail(
			$recipe,
			'large',
			array(
				'class'    => 'recipe__img',
				'sizes'    => $sizes,
				'loading'  => 'lazy',
				'decoding' => 'async',
			)
		);
		?>
	</div>
	<<?php echo $heading; ?> class="recipe__title recipe__text">
		<a class="recipe__link" href="<?php echo esc_url( get_permalink( $recipe ) ); ?>"><?php echo esc_html( get_the_title( $recipe ) ); ?></a>
	</<?php echo $heading; ?>>
	<p class="recipe__excerpt recipe__text"><?php echo esc_html( get_the_excerpt( $recipe ) ); ?></p>
	<p class="recipe__meta recipe__text">
		<time datetime="<?php echo esc_attr( get_the_date( 'Y-m-d', $recipe ) ); ?>"><?php echo esc_html( get_the_date( '', $recipe ) ); ?></time>
		<span aria-hidden="true">·</span>
		<span class="recipe__read">
			<?php echo safrozen_icon( 'clock', array( 'width' => 16, 'height' => 16 ) ); // phpcs:ignore ?>
			<?php echo esc_html( $read ); ?>
		</span>
	</p>
</article>
