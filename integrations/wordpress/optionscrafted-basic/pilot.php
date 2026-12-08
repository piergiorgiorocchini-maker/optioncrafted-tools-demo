<?php
namespace OptionsCrafted\Basic;

defined( 'ABSPATH' ) || exit;

const ARTICLE_CASE = 'csp-article';
const PILOT_ACTION = 'oc_basic_first_recalc';
const PILOT_STATE = '_oc_basic_pilot_state';

function article_case( $value ) {
    return ARTICLE_CASE === $value ? ARTICLE_CASE : '';
}

function entry_url( $page, $source, $case ) {
    return $case
        ? add_query_arg( array( 'from' => 'article', 'case' => ARTICLE_CASE ), $page )
        : add_query_arg( 'from', $source, $page );
}

function metrics_enabled() {
    return defined( 'OC_BASIC_PILOT_METRICS' ) && true === OC_BASIC_PILOT_METRICS;
}

function increment_pilot_count( $event ) {
    if ( ! metrics_enabled() || ! in_array( $event, array( 'arrival', 'activation', 'recalculation' ), true ) ) {
        return;
    }
    global $wpdb;
    // Aggregate counters only. No cookie, email, query, input, or IP is stored here.
    $name = 'oc_basic_pilot_' . $event;
    // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery -- atomic non-autoloaded aggregate.
    $wpdb->query( $wpdb->prepare(
        "INSERT INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, '1', 'no')
        ON DUPLICATE KEY UPDATE option_value = CAST(option_value AS UNSIGNED) + 1",
        $name
    ) );
    wp_cache_delete( $name, 'options' );
    wp_cache_delete( 'notoptions', 'options' );
}

function advance_pilot_state( $user_id, $before, $after, $event ) {
    if ( ! $user_id || ! metrics_enabled() ) {
        return;
    }
    // A conditional update makes the transition atomic across simultaneous tabs.
    if ( update_user_meta( $user_id, PILOT_STATE, $after, $before ) ) {
        increment_pilot_count( $event );
    }
}

add_action( 'template_redirect', function () {
    if ( ! metrics_enabled() || is_user_logged_in() || ! page_has_workspace() || ! assets_ready()
        || 'GET' !== request_value( $_SERVER, 'REQUEST_METHOD' )
        || 'article' !== request_value( $_GET, 'from' )
        || ! article_case( request_value( $_GET, 'case' ) ) || isset( $_GET['basic-status'] ) ) {
        return;
    }
    increment_pilot_count( 'arrival' );
}, 5 );

add_action( 'wp_login', function ( $login, $user ) {
    if ( 'created' === get_user_meta( $user->ID, PILOT_STATE, true ) ) {
        advance_pilot_state( $user->ID, 'created', 'activated', 'activation' );
    }
}, 10, 2 );

add_action( 'wp_ajax_' . PILOT_ACTION, function () {
    if ( 'POST' !== request_value( $_SERVER, 'REQUEST_METHOD' ) ) {
        wp_send_json_error( null, 405 );
    }
    check_ajax_referer( PILOT_ACTION, 'nonce' );
    $id = get_current_user_id();
    if ( 'activated' === get_user_meta( $id, PILOT_STATE, true ) ) {
        advance_pilot_state( $id, 'activated', 'calculated', 'recalculation' );
    }
    wp_send_json_success();
} );

add_filter( 'login_redirect', function ( $redirect, $requested, $user ) {
    // The setup email also links to the scenario, including when opened on another device.
    // Native login with no explicit destination (e.g. after reset) should work too.
    $default_login = ! $requested || untrailingslashit( $requested ) === untrailingslashit( admin_url() );
    if ( ! $user instanceof \WP_User || ! $user->exists() || ! $default_login || ! in_array( 'subscriber', $user->roles, true )
        || ARTICLE_CASE !== get_user_meta( $user->ID, '_oc_basic_entry_case', true ) ) {
        return $redirect;
    }
    $page = get_post( (int) get_user_meta( $user->ID, '_oc_basic_entry_page', true ) );
    if ( ! $page || 'publish' !== $page->post_status || ! has_shortcode( $page->post_content, SHORTCODE ) ) {
        return $redirect;
    }
    return entry_url( get_permalink( $page ), 'article', ARTICLE_CASE );
}, 10, 3 );

add_action( 'admin_menu', function () {
    add_management_page( 'OptionsCrafted Basic Pilot', 'OptionsCrafted Basic Pilot', 'manage_options', 'oc-basic-pilot', function () {
        if ( ! current_user_can( 'manage_options' ) ) {
            wp_die( 'Not available.' );
        }
        echo '<div class="wrap"><h1>OptionsCrafted Basic Pilot</h1>';
        echo metrics_enabled() ? '<p>Operational counts are enabled.</p>' : '<p>Operational counts are off. No pilot events are recorded.</p>';
        echo '<dl>';
        foreach ( array( 'arrival' => 'Article landing requests', 'activation' => 'New pilot accounts with first sign-in', 'recalculation' => 'Activated pilot accounts with first recalculation' ) as $event => $label ) {
            echo '<dt>' . esc_html( $label ) . '</dt><dd>' . esc_html( (string) get_option( 'oc_basic_pilot_' . $event, 0 ) ) . '</dd>';
        }
        echo '</dl><p>Landing requests are not unique people or guaranteed human clicks. No personal details or calculation inputs appear here.</p></div>';
    } );
} );

// If an existing member starts recovery from the article, include the same
// safe scenario sign-in link in the native recovery email. Do not edit their profile.
add_filter( 'retrieve_password_message', function ( $message ) {
    if ( 'POST' !== request_value( $_SERVER, 'REQUEST_METHOD' ) ) {
        return $message;
    }
    $redirect = wp_validate_redirect( request_value( $_POST, 'redirect_to' ), '' );
    $base = wp_parse_url( home_url() );
    $target = wp_parse_url( $redirect );
    if ( ! $redirect || empty( $target['host'] ) || empty( $base['host'] )
        || 0 !== strcasecmp( $target['host'], $base['host'] )
        || ( $target['scheme'] ?? '' ) !== ( $base['scheme'] ?? '' )
        || ( $target['port'] ?? null ) !== ( $base['port'] ?? null ) ) {
        return $message;
    }
    parse_str( $target['query'] ?? '', $args );
    if ( ! article_case( $args['case'] ?? '' ) ) {
        return $message;
    }
    $page = get_post( url_to_postid( $redirect ) );
    if ( ! $page || 'publish' !== $page->post_status || ! has_shortcode( $page->post_content, SHORTCODE ) ) {
        return $message;
    }
    return $message . "\nAfter setting a password, return to the Cash-Secured Put article example:\n"
        . entry_url( get_permalink( $page ), 'article', ARTICLE_CASE ) . "\n";
} );
