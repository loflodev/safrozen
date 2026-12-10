<?php
/**
 * Address search for the checkout (addressLookup.ts): Google Places API (New) behind
 * two REST routes, so the key stays on the server.
 *
 *   GET /wp-json/legim/v1/places/suggest?q=4520 boul saint&session=…  → [{id, main, secondary}]
 *   GET /wp-json/legim/v1/places/details?id=…&session=…              → {address_1, address_2, city, state, postcode, country, partial}
 *
 * The key is the store locator's (Réglages Safrozen › google_geocoding_key) with "Places API (New)"
 * enabled on it. One session token runs from the first keystroke to the details call, so Google
 * bills the search as one session. Answers are cached (suggestions an hour, details a month), and
 * each visitor gets at most LEGIM_PLACES_LIMIT uncached look-ups per 10 minutes.
 */

defined( 'ABSPATH' ) || exit;

const LEGIM_PLACES_LIMIT = 120;

add_action(
	'rest_api_init',
	function () {
		$session = array(
			'type'              => 'string',
			'validate_callback' => fn( $v ) => is_string( $v ) && preg_match( '/^[A-Za-z0-9-]{8,64}$/', $v ),
		);
		register_rest_route(
			'legim/v1',
			'/places/suggest',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => 'legim_places_suggest',
				'args'                => array(
					'q'       => array(
						'required'          => true,
						'type'              => 'string',
						'validate_callback' => fn( $v ) => is_string( $v ) && mb_strlen( trim( $v ) ) >= 3 && mb_strlen( $v ) <= 120,
					),
					'session' => $session,
				),
			)
		);
		register_rest_route(
			'legim/v1',
			'/places/details',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => 'legim_places_details',
				'args'                => array(
					'id'      => array(
						'required'          => true,
						'type'              => 'string',
						'validate_callback' => fn( $v ) => is_string( $v ) && preg_match( '/^[A-Za-z0-9_-]{10,300}$/', $v ),
					),
					'session' => $session,
				),
			)
		);
	}
);

/** Counts an uncached look-up for this visitor; a WP_Error once over the limit. */
function legim_places_throttle(): ?WP_Error {
	$ip    = 'legim_places_ip_' . md5( (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ) );
	$count = (int) get_transient( $ip );
	if ( $count >= LEGIM_PLACES_LIMIT ) {
		return new WP_Error( 'too_many', 'Trop de recherches. Réessayez dans quelques minutes.', array( 'status' => 429 ) );
	}
	set_transient( $ip, $count + 1, 10 * MINUTE_IN_SECONDS );
	return null;
}

/** @return array|WP_Error Google's decoded answer. */
function legim_places_fetch( string $method, string $url, array $headers, ?array $body = null ) {
	$response = wp_remote_request(
		$url,
		array(
			'method'  => $method,
			'timeout' => 8,
			'headers' => $headers + array(
				'Content-Type'   => 'application/json',
				'X-Goog-Api-Key' => legim_geocode_key(),
			),
			'body'    => $body ? wp_json_encode( $body ) : null,
		)
	);
	$code = (int) wp_remote_retrieve_response_code( $response );
	$data = is_wp_error( $response ) ? null : json_decode( wp_remote_retrieve_body( $response ), true );
	if ( 200 !== $code || ! is_array( $data ) ) {
		// A disabled API, a restricted key or a quota: the reason goes to the log, not the visitor.
		error_log( 'legim places: ' . ( is_wp_error( $response ) ? $response->get_error_message() : "HTTP $code " . ( $data['error']['message'] ?? '' ) ) ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions
		return new WP_Error( 'places_failed', 'La recherche ne répond pas.', array( 'status' => 502 ) );
	}
	return $data;
}

/** @return WP_REST_Response|WP_Error */
function legim_places_suggest( WP_REST_Request $request ) {
	if ( ! legim_geocode_key() ) {
		return new WP_Error( 'no_key', 'La recherche d’adresse n’est pas configurée.', array( 'status' => 503 ) );
	}
	$query = trim( preg_replace( '/\s+/', ' ', (string) $request['q'] ) );
	$cache = 'legim_places_q_' . md5( mb_strtolower( $query ) );
	$hits  = get_transient( $cache );
	if ( false === $hits ) {
		$limited = legim_places_throttle();
		if ( $limited ) {
			return $limited;
		}
		$body = array(
			'input'               => $query,
			'includedRegionCodes' => array( 'ca' ),
			'regionCode'          => 'ca',
			'languageCode'        => 'fr',
			// Québec first: a circle over the Montréal area, where the shop delivers.
			'locationBias'        => array(
				'circle' => array(
					'center' => array(
						'latitude'  => 45.55,
						'longitude' => -73.65,
					),
					'radius' => 50000.0,
				),
			),
		);
		if ( $request['session'] ) {
			$body['sessionToken'] = (string) $request['session'];
		}
		$data = legim_places_fetch( 'POST', 'https://places.googleapis.com/v1/places:autocomplete', array(), $body );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$hits = array();
		foreach ( $data['suggestions'] ?? array() as $suggestion ) {
			$place = $suggestion['placePrediction'] ?? null;
			if ( ! $place || empty( $place['placeId'] ) ) {
				continue;
			}
			$hits[] = array(
				'id'        => (string) $place['placeId'],
				'main'      => (string) ( $place['structuredFormat']['mainText']['text'] ?? $place['text']['text'] ?? '' ),
				'secondary' => (string) ( $place['structuredFormat']['secondaryText']['text'] ?? '' ),
			);
			if ( count( $hits ) === 5 ) {
				break;
			}
		}
		set_transient( $cache, $hits, HOUR_IN_SECONDS );
	}
	return new WP_REST_Response( $hits );
}

/** @return WP_REST_Response|WP_Error */
function legim_places_details( WP_REST_Request $request ) {
	if ( ! legim_geocode_key() ) {
		return new WP_Error( 'no_key', 'La recherche d’adresse n’est pas configurée.', array( 'status' => 503 ) );
	}
	$id      = (string) $request['id'];
	$cache   = 'legim_places_p_' . md5( $id );
	$address = get_transient( $cache );
	if ( false === $address ) {
		$limited = legim_places_throttle();
		if ( $limited ) {
			return $limited;
		}
		$url  = 'https://places.googleapis.com/v1/places/' . rawurlencode( $id ) . '?' . http_build_query(
			array_filter(
				array(
					'languageCode' => 'fr',
					'sessionToken' => (string) $request['session'],
				)
			)
		);
		$data = legim_places_fetch( 'GET', $url, array( 'X-Goog-FieldMask' => 'addressComponents' ) );
		if ( is_wp_error( $data ) ) {
			return $data;
		}
		$address = legim_places_address( $data['addressComponents'] ?? array() );
		set_transient( $cache, $address, MONTH_IN_SECONDS );
	}
	return new WP_REST_Response( $address );
}

/**
 * Google's address components as WooCommerce's address fields. "partial" when the
 * place has no civic number (a street or a postal code): the customer completes it.
 */
function legim_places_address( array $components ): array {
	$part = function ( string $type, string $form = 'longText' ) use ( $components ): string {
		foreach ( $components as $c ) {
			if ( in_array( $type, $c['types'] ?? array(), true ) ) {
				return (string) ( $c[ $form ] ?? '' );
			}
		}
		return '';
	};
	$number   = $part( 'street_number' );
	$route    = $part( 'route' );
	$postcode = strtoupper( preg_replace( '/\s/', '', $part( 'postal_code' ) ) );
	return array(
		// Québec writes the number first, then a comma: "4520, boulevard Saint-Laurent".
		'address_1' => trim( $number && $route ? "$number, $route" : $number . $route ),
		'address_2' => $part( 'subpremise' ),
		'city'      => $part( 'locality' ) ?: $part( 'sublocality' ) ?: $part( 'postal_town' ) ?: $part( 'administrative_area_level_3' ),
		'state'     => $part( 'administrative_area_level_1', 'shortText' ),
		'postcode'  => 6 === strlen( $postcode ) ? substr( $postcode, 0, 3 ) . ' ' . substr( $postcode, 3 ) : $postcode,
		'country'   => $part( 'country', 'shortText' ) ?: 'CA',
		'partial'   => ! $number || ! $route,
	);
}
