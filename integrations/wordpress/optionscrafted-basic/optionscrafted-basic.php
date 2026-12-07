<?php
/**
 * Plugin Name: OptionsCrafted Basic
 * Description: First-party Basic account registration and standalone educational calculators.
 * Version: 0.1.0
 * Requires PHP: 7.4
 */
namespace OptionsCrafted\Basic;

defined( 'ABSPATH' ) || exit;

const SHORTCODE = 'optionscrafted_basic';
const SIGNUP = 'oc_basic_signup';

function page_has_workspace() {
    $post = get_queried_object();
    return is_singular() && $post instanceof \WP_Post && has_shortcode( $post->post_content, SHORTCODE );
}

function prevent_cache() {
    if ( ! defined( 'DONOTCACHEPAGE' ) ) {
        define( 'DONOTCACHEPAGE', true );
    }
    nocache_headers();
}

add_action( 'template_redirect', function () {
    if ( page_has_workspace() ) {
        prevent_cache();
    }
}, 0 );

function assets_ready() {
    return is_readable( __DIR__ . '/assets/basic.js' ) && is_readable( __DIR__ . '/assets/basic.css' );
}

function source( $value ) {
    return is_string( $value ) && in_array( $value, array( 'book', 'newsletter' ), true ) ? $value : 'direct';
}

function request_value( array $request, $key ) {
    return isset( $request[ $key ] ) && is_string( $request[ $key ] ) ? wp_unslash( $request[ $key ] ) : '';
}

function enqueue_tools() {
    $url = plugin_dir_url( __FILE__ ) . 'assets/';
    wp_enqueue_style( 'oc-basic-tools', $url . 'basic.css', array(), (string) filemtime( __DIR__ . '/assets/basic.css' ) );
    wp_enqueue_script( 'oc-basic-tools', $url . 'basic.js', array(), (string) filemtime( __DIR__ . '/assets/basic.js' ), true );
}

add_action( 'wp_enqueue_scripts', function () {
    if ( is_user_logged_in() && page_has_workspace() && assets_ready() ) {
        enqueue_tools();
    }
} );

add_shortcode( SHORTCODE, function () {
    static $rendered = false;
    if ( $rendered ) {
        return '';
    }
    $rendered = true;
    $page_id = get_queried_object_id();
    $page_url = get_permalink( $page_id );
    if ( ! page_has_workspace() || ! $page_url || ! assets_ready() ) {
        return '<p>OptionsCrafted Basic is not available yet.</p>';
    }
    if ( is_user_logged_in() ) {
        return '<section aria-label="OptionsCrafted Basic"><h2>Your Basic tools</h2>'
            . '<div data-oc-basic-tools></div><noscript>Enable JavaScript to use the calculators.</noscript>'
            . '<p><a href="' . esc_url( wp_logout_url( $page_url ) ) . '">Sign out</a></p></section>';
    }

    $source = source( request_value( $_GET, 'from' ) );
    $status = request_value( $_GET, 'basic-status' );
    $notices = array(
        'check-email' => 'If this address can be registered, check your inbox for the link to set your password. Already registered or didn’t get an email? Use Reset password below.',
        'invalid'     => 'Enter a valid email address and try again.',
        'retry'       => 'The form expired. Reload this page and try again.',
    );
    $intro = array(
        'book'       => 'Put the book into practice with free manual calculators.',
        'newsletter' => 'Put the newsletter into practice with free manual calculators.',
        'direct'     => 'Practice valuation and options strategies with free manual calculators.',
    );
    ob_start();
    ?>
    <section aria-label="OptionsCrafted Basic registration">
      <h2>Create a free Basic account</h2>
      <p><?php echo esc_html( $intro[ $source ] ); ?> No payment or brokerage account required.</p>
      <?php if ( isset( $notices[ $status ] ) ) : ?>
        <p role="status"><?php echo esc_html( $notices[ $status ] ); ?></p>
      <?php endif; ?>
      <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
        <input type="hidden" name="action" value="<?php echo esc_attr( SIGNUP ); ?>">
        <input type="hidden" name="page_id" value="<?php echo esc_attr( $page_id ); ?>">
        <input type="hidden" name="source" value="<?php echo esc_attr( $source ); ?>">
        <?php wp_nonce_field( SIGNUP . '_' . $page_id, '_oc_nonce', false ); ?>
        <p><label for="oc-basic-email">Email address</label><br>
          <input type="email" name="email" id="oc-basic-email" autocomplete="email" maxlength="100" required></p>
        <p><button type="submit">Create Basic account</button></p>
      </form>
      <p>Creating an account does not subscribe you to the newsletter.
        <?php if ( get_privacy_policy_url() ) : ?>
          <a href="<?php echo esc_url( get_privacy_policy_url() ); ?>">Privacy policy</a>.
        <?php endif; ?>
      </p>
      <h3>Already have an account?</h3>
      <?php wp_login_form( array( 'redirect' => $page_url, 'label_username' => 'Email or username', 'remember' => false ) ); ?>
      <p><a href="<?php echo esc_url( wp_lostpassword_url( $page_url ) ); ?>">Reset password</a></p>
    </section>
    <?php
    return ob_get_clean();
} );

function signup_redirect( $page, $source, $status ) {
    wp_safe_redirect( add_query_arg( array( 'from' => $source, 'basic-status' => $status ), $page ), 303 );
    exit;
}

// Use a fixed window per connection address; log neither the email nor the IP here.
function allow_signup_attempt() {
    $ip = request_value( $_SERVER, 'REMOTE_ADDR' );
    $key = 'ocb_ip_' . hash_hmac( 'sha256', $ip . ':' . (string) floor( time() / 900 ), wp_salt( 'nonce' ) );
    $attempts = (int) get_transient( $key );
    if ( $attempts >= 8 ) {
        return false;
    }
    set_transient( $key, $attempts + 1, 15 * MINUTE_IN_SECONDS );
    return true;
}

add_action( 'admin_post_nopriv_' . SIGNUP, function () {
    $page_id = absint( request_value( $_POST, 'page_id' ) );
    $post = get_post( $page_id );
    if ( 'POST' !== request_value( $_SERVER, 'REQUEST_METHOD' ) || ! $page_id || ! $post
        || 'publish' !== $post->post_status || ! has_shortcode( $post->post_content, SHORTCODE ) || ! assets_ready() ) {
        wp_die( 'Basic registration is not available.', '', array( 'response' => 400 ) );
    }
    $page = get_permalink( $post );
    $source = source( request_value( $_POST, 'source' ) );
    if ( ! wp_verify_nonce( request_value( $_POST, '_oc_nonce' ), SIGNUP . '_' . $page_id ) ) {
        signup_redirect( $page, $source, 'retry' );
    }

    $email = strtolower( trim( request_value( $_POST, 'email' ) ) );
    if ( strlen( $email ) > 100 || ! is_email( $email ) ) {
        signup_redirect( $page, $source, 'invalid' );
    }
    if ( ! allow_signup_attempt() || email_exists( $email ) ) {
        signup_redirect( $page, $source, 'check-email' );
    }

    // Do not accept client-supplied roles, passwords, or marketing permissions.
    $login = 'oc_' . strtolower( wp_generate_password( 24, false, false ) );
    $id = wp_insert_user( array(
        'user_login'   => $login,
        'user_email'   => $email,
        'user_pass'    => wp_generate_password( 48, true, true ),
        'role'         => 'subscriber',
        'display_name' => 'OptionsCrafted member',
        'meta_input'   => array( 'oc_basic_source' => $source ),
    ) );
    if ( ! is_wp_error( $id ) ) {
        $message = static function ( $original, $key, $user_login ) use ( $page ) {
            $set_password = network_site_url(
                'wp-login.php?login=' . rawurlencode( $user_login ) . '&key=' . rawurlencode( $key ) . '&action=rp',
                'login'
            );
            return "Welcome to OptionsCrafted Basic.\n\nSet your password: " . $set_password
                . "\n\nThen sign in with your email address: " . $page
                . "\n\nIf you didn’t request this account, you can ignore this email.\n";
        };
        $title = static function () { return 'Set your OptionsCrafted Basic password'; };
        add_filter( 'retrieve_password_message', $message, 10, 3 );
        add_filter( 'retrieve_password_title', $title );
        retrieve_password( $login );
        remove_filter( 'retrieve_password_title', $title );
        remove_filter( 'retrieve_password_message', $message, 10 );
    }
    signup_redirect( $page, $source, 'check-email' );
} );
