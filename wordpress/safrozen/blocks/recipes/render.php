<?php
/**
 * Recipes (CLAUDE.md §12): the three latest posts, newest first. The newest
 * is the lead card from 900px; the "see all" link goes to the posts page.
 *
 * @var array $block
 */

defined( 'ABSPATH' ) || exit;

$posts   = get_posts(
	array(
		'numberposts'      => 3,
		'post_type'        => 'post',
		'suppress_filters' => false,
	)
);
$archive = safrozen_recipes_url();
?>
<section id="<?php echo esc_attr( safrozen_block_id( $block, 'recettes' ) ); ?>" class="section recipes" data-reveal-on aria-labelledby="recipes-title">
	<div class="section__head recipes__head">
		<div>
			<h2 class="section__title recipes__title" id="recipes-title"><?php echo esc_html( safrozen_field( 'title' ) ); ?></h2>
			<?php if ( safrozen_field( 'lede' ) ) : ?>
				<p class="section__lede recipes__lede"><?php echo esc_html( safrozen_field( 'lede' ) ); ?></p>
			<?php endif; ?>
		</div>
		<a class="recipes__all" href="<?php echo esc_url( $archive ); ?>">
			<?php echo esc_html( safrozen_field( 'link_label', false, __( 'Voir toutes les recettes', 'safrozen' ) ) ); ?>
			<?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore ?>
		</a>
	</div>

	<ol class="recipes__list swipe-row" data-swipe aria-label="<?php echo esc_attr( safrozen_field( 'title' ) ); ?>">
		<?php foreach ( $posts as $i => $recipe ) : ?>
			<li class="recipe" style="--i: <?php echo (int) $i; ?>">
				<?php
				// Measured: the lead's dish reaches 648px from 1270px; the rows' are 163px from 900px; below, one card per
				// row (80vw) or the phone swipe row (60vw).
				$sizes = 0 === $i
					? '(min-width: 1270px) 648px, (min-width: 900px) calc(36vw + 190px), (min-width: 600px) 80vw, 60vw'
					: '(min-width: 900px) 163px, (min-width: 600px) 80vw, 60vw';
				get_template_part( 'template-parts/recipe-card', null, array( 'post' => $recipe, 'sizes' => $sizes ) );
				?>
			</li>
		<?php endforeach; ?>
	</ol>
</section>
