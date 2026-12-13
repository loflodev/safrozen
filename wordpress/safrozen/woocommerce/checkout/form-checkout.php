<?php
/**
 * Commande (Checkout.tsx): three steps on one page (coordonnées, livraison,
 * paiement) beside the summary, 7 / 5 from 900px. All three steps sit in
 * WooCommerce's one checkout form, so its checkout.js still refreshes the
 * totals and posts the order; js/checkout.ts shows one step at a time and
 * checks each step's fields before the next opens.
 *
 * Overrides woocommerce/templates/checkout/form-checkout.php 9.4.0; the form's
 * name, classes, fields and hooks are WooCommerce's.
 *
 * @var WC_Checkout $checkout
 * @version 9.4.0
 */

defined( 'ABSPATH' ) || exit;

// The theme draws its own coupon form in the summary and its own sign-in line.
remove_action( 'woocommerce_before_checkout_form', 'woocommerce_checkout_coupon_form', 10 );
remove_action( 'woocommerce_before_checkout_form', 'woocommerce_checkout_login_form', 10 );
do_action( 'woocommerce_before_checkout_form', $checkout );

if ( ! $checkout->is_registration_enabled() && $checkout->is_registration_required() && ! is_user_logged_in() ) {
	echo '<p class="notice">' . esc_html__( 'Connectez-vous pour commander.', 'safrozen' ) . '</p>';
	return;
}

$billing  = safrozen_checkout_values( 'billing' );
$shipping = safrozen_checkout_values( 'shipping' );
$order    = safrozen_checkout_values( 'order' );
// E-mail first, then phone (Woo lists the phone first), then the name; the address follows on its own.
$contact = array_filter( array( 'billing_email' => $billing['billing_email'] ?? null, 'billing_phone' => $billing['billing_phone'] ?? null ) );
$names   = array_intersect_key( $billing, array_flip( array( 'billing_first_name', 'billing_last_name' ) ) );
$address = array_diff_key( $billing, $contact, $names );
// "Livrer à cette adresse ?" has no answer until the customer gives one; then it's kept in their
// session (inc/checkout.php), so a reload shows it again. A posted form drawn again keeps its own.
// phpcs:ignore WordPress.Security.NonceVerification.Missing -- re-renders a posted choice; Woo checks the post.
$posted    = 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) && isset( $_POST['billing_email'] );
$same      = $posted ? ( empty( $_POST['ship_to_different_address'] ) ? '1' : '0' ) : safrozen_same_address_choice(); // phpcs:ignore WordPress.Security.NonceVerification.Missing
$elsewhere = '0' === $same;
$steps     = array( __( 'Coordonnées', 'safrozen' ), __( 'Livraison', 'safrozen' ), __( 'Paiement', 'safrozen' ) );
?>
<div class="checkout__layout">
	<div>
		<ol class="steps" aria-label="<?php esc_attr_e( 'Étapes de la commande', 'safrozen' ); ?>" data-steps>
			<?php foreach ( $steps as $i => $label ) : ?>
				<li class="steps__item" data-state="<?php echo 0 === $i ? 'current' : 'todo'; ?>">
					<button type="button" class="steps__btn" data-go="<?php echo (int) $i; ?>" disabled<?php echo 0 === $i ? ' aria-current="step"' : ''; ?>>
						<span class="steps__dot" aria-hidden="true"><span class="steps__num"><?php echo (int) $i + 1; ?></span><?php echo safrozen_icon( 'check' ); // phpcs:ignore WordPress.Security.EscapeOutput ?></span>
						<span class="steps__label"><?php echo esc_html( $label ); ?><span class="visually-hidden" data-done-label hidden> <?php esc_html_e( '(terminé, modifier)', 'safrozen' ); ?></span></span>
					</button>
				</li>
			<?php endforeach; ?>
		</ol>

		<?php if ( ! is_user_logged_in() ) : ?>
			<p class="notice checkout__login" data-step-only="0">
				<?php esc_html_e( 'Déjà client ?', 'safrozen' ); ?>
				<a class="link" href="<?php echo esc_url( add_query_arg( 'redirect_to', rawurlencode( wc_get_checkout_url() ), wc_get_page_permalink( 'myaccount' ) ) ); ?>"><?php esc_html_e( 'Connectez-vous', 'safrozen' ); ?></a>
				<?php esc_html_e( 'pour retrouver vos adresses. Sinon, commandez simplement en invité.', 'safrozen' ); ?>
			</p>
		<?php endif; ?>

		<form name="checkout" method="post" class="checkout woocommerce-checkout panel checkout__form" action="<?php echo esc_url( wc_get_checkout_url() ); ?>" enctype="multipart/form-data" novalidate aria-label="<?php esc_attr_e( 'Commande', 'safrozen' ); ?>" data-checkout>
			<div data-error-summary></div>
			<?php do_action( 'woocommerce_checkout_before_customer_details' ); ?>

			<section class="checkout__step" data-step="0" aria-labelledby="step-0-title">
				<h2 class="panel__title" id="step-0-title" tabindex="-1"><?php esc_html_e( 'Vos coordonnées', 'safrozen' ); ?></h2>
				<?php do_action( 'woocommerce_before_checkout_billing_form', $checkout ); ?>
				<?php
				/*
				 * Step 1 as a conversation (js/checkoutFlow.ts): one question at a time; an
				 * answered one folds into a card with "Modifier". Without JS every block shows.
				 */
				?>
				<div class="flow" data-flow>
					<section class="flow__block" data-block="names" aria-labelledby="block-names-title">
						<h3 class="flow__question" id="block-names-title"><?php esc_html_e( 'À quel nom passons-nous la commande ?', 'safrozen' ); ?></h3>
						<div class="flow__edit" data-block-edit>
							<div class="form-grid form-grid--2">
								<?php echo safrozen_address_fields( 'billing', $names ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
							</div>
							<button type="button" class="btn-chip flow__ok" data-block-ok hidden><?php esc_html_e( 'Continuer', 'safrozen' ); ?> <?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore WordPress.Security.EscapeOutput ?></button>
						</div>
					</section>

					<section class="flow__block" data-block="contact" aria-labelledby="block-contact-title">
						<h3 class="flow__question" id="block-contact-title">
							<?php
							/* translators: %s: the customer's first name, filled in by the script. */
							printf( esc_html__( 'Merci%s ! Où pouvons-nous vous joindre ?', 'safrozen' ), '<span data-first-name></span>' );
							?>
						</h3>
						<p class="flow__why" id="block-contact-why"><?php esc_html_e( 'Votre courriel reçoit la confirmation et le suivi de la commande. Le livreur vous appelle à l’arrivée.', 'safrozen' ); ?></p>
						<div class="flow__edit" data-block-edit>
							<div class="form-grid form-grid--2">
								<?php
								foreach ( $contact as $key => $field ) {
									echo safrozen_checkout_field( $key, $field, $field['value'] ); // phpcs:ignore WordPress.Security.EscapeOutput
								}
								?>
							</div>
							<button type="button" class="btn-chip flow__ok" data-block-ok hidden><?php esc_html_e( 'Continuer', 'safrozen' ); ?> <?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore WordPress.Security.EscapeOutput ?></button>
						</div>
					</section>

					<section class="flow__block" data-block="billing" aria-labelledby="block-billing-title">
						<?php // js/addressLookup.ts turns the address into a search, a card and these fields to edit. ?>
						<h3 class="flow__question" id="block-billing-title"><?php esc_html_e( 'Quelle est votre adresse de facturation ?', 'safrozen' ); ?></h3>
						<div class="form-grid form-grid--2" data-address="billing">
							<?php echo safrozen_address_fields( 'billing', $address ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
						</div>
						<?php do_action( 'woocommerce_after_checkout_billing_form', $checkout ); ?>
					</section>

				<?php if ( WC()->cart->needs_shipping() ) : ?>
					<section class="flow__block" data-block="delivery">
						<fieldset class="field segmented" data-same>
							<legend class="flow__question"><?php esc_html_e( 'Livrer à cette adresse ?', 'safrozen' ); ?></legend>
							<div class="segmented__options">
								<label class="segmented__option">
									<input type="radio" name="safrozen_same_address" value="1" id="same-address-yes" data-same-choice<?php checked( '1' === $same ); ?>>
									<?php esc_html_e( 'Oui', 'safrozen' ); ?>
								</label>
								<label class="segmented__option">
									<input type="radio" name="safrozen_same_address" value="0" data-same-choice<?php checked( '0' === $same ); ?>>
									<?php esc_html_e( 'Non', 'safrozen' ); ?>
								</label>
							</div>
						</fieldset>
						<?php // Woo's own switch, kept in step with the choice above (js/checkout.ts). ?>
						<p id="ship-to-different-address" hidden>
							<input type="checkbox" name="ship_to_different_address" value="1" tabindex="-1"<?php checked( $elsewhere ); ?>>
						</p>
						<div class="shipping_address checkout__ship" data-shipping-fields<?php echo $elsewhere ? '' : ' hidden'; ?>>
							<h3 class="flow__question"><?php esc_html_e( 'À quelle adresse livrons-nous ?', 'safrozen' ); ?></h3>
							<?php do_action( 'woocommerce_before_checkout_shipping_form', $checkout ); ?>
							<div class="form-grid form-grid--2" data-address="shipping">
								<?php echo safrozen_address_fields( 'shipping', $shipping ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
							</div>
							<?php do_action( 'woocommerce_after_checkout_shipping_form', $checkout ); ?>
						</div>
					</section>
				<?php endif; ?>
				</div>
			</section>

			<section class="checkout__step" data-step="1" aria-labelledby="step-1-title" hidden>
				<h2 class="panel__title" id="step-1-title" tabindex="-1"><?php esc_html_e( 'Livraison', 'safrozen' ); ?></h2>
				<?php if ( WC()->cart->needs_shipping() ) : ?>
					<fieldset class="checkout__choices">
						<legend class="form-subhead"><?php echo esc_html( safrozen_standard_only() ? __( 'Votre livraison', 'safrozen' ) : __( 'Mode de livraison', 'safrozen' ) ); ?></legend>
						<?php echo safrozen_checkout_delivery(); // phpcs:ignore WordPress.Security.EscapeOutput ?>
					</fieldset>
				<?php endif; ?>

				<?php do_action( 'woocommerce_before_order_notes', $checkout ); ?>
				<?php
				foreach ( $order as $key => $field ) {
					echo safrozen_checkout_field( $key, $field, $field['value'] ); // phpcs:ignore WordPress.Security.EscapeOutput
				}
				?>
				<?php do_action( 'woocommerce_after_order_notes', $checkout ); ?>
			</section>

			<?php do_action( 'woocommerce_checkout_after_customer_details' ); ?>

			<section class="checkout__step" data-step="2" aria-labelledby="step-2-title" hidden>
				<h2 class="panel__title" id="step-2-title" tabindex="-1"><?php esc_html_e( 'Paiement', 'safrozen' ); ?></h2>
				<?php woocommerce_checkout_payment(); ?>
			</section>

			<div class="checkout__actions" data-step-actions>
				<button type="button" class="btn-ghost checkout__back" data-back hidden><?php esc_html_e( 'Retour', 'safrozen' ); ?></button>
				<button type="button" class="btn-chip" data-next>
					<?php esc_html_e( 'Continuer', 'safrozen' ); ?>
					<?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
				</button>
			</div>
		</form>
	</div>

	<div class="checkout__aside">
		<section class="summary panel" id="order_review" aria-labelledby="summary-title">
			<h2 class="panel__title" id="summary-title"><?php esc_html_e( 'Récapitulatif', 'safrozen' ); ?></h2>
			<?php woocommerce_order_review(); ?>
			<?php if ( wc_coupons_enabled() ) : ?>
				<form class="coupon" method="post" data-coupon-form<?php echo WC()->cart->get_coupons() ? ' hidden' : ''; ?>>
					<label class="field__label" for="coupon_code"><?php esc_html_e( 'Code promo', 'safrozen' ); ?></label>
					<div class="coupon__row">
						<input id="coupon_code" class="field__control" name="coupon_code" autocomplete="off" autocapitalize="characters" aria-describedby="coupon-msg">
						<button type="submit" class="btn-ghost"><?php esc_html_e( 'Appliquer', 'safrozen' ); ?></button>
					</div>
					<p class="field__help" id="coupon-msg" aria-live="polite"></p>
				</form>
			<?php endif; ?>
			<div class="summary__action">
				<a class="link checkout__edit" href="<?php echo esc_url( wc_get_cart_url() ); ?>"><?php esc_html_e( 'Modifier le panier', 'safrozen' ); ?></a>
			</div>
		</section>
	</div>
</div>
<?php // The phones' buy bar (buy-bar.css): the total and the step's next action; js/checkout.ts keeps both current. ?>
<div class="buy-bar" data-buy-bar="checkout" role="region" aria-label="<?php esc_attr_e( 'Total et prochaine étape', 'safrozen' ); ?>">
	<span class="buy-bar__text">
		<span class="buy-bar__label"><?php esc_html_e( 'Total', 'safrozen' ); ?></span>
		<span class="price buy-bar__price"><?php echo wp_kses_post( WC()->cart->get_total() ); ?></span>
	</span>
	<p class="buy-bar__hint" data-bar-hint hidden><?php esc_html_e( 'Encore quelques questions', 'safrozen' ); ?></p>
	<button type="button" class="btn-chip buy-bar__action" data-bar-next data-busy="<?php esc_attr_e( 'Paiement en cours…', 'safrozen' ); ?>">
		<span data-bar-label><?php esc_html_e( 'Vers la livraison', 'safrozen' ); ?></span>
		<?php echo safrozen_icon( 'arrow-right' ); // phpcs:ignore WordPress.Security.EscapeOutput ?>
	</button>
</div>
<?php
do_action( 'woocommerce_after_checkout_form', $checkout );
