<?php
/**
 * Plugin Name: OptionsCrafted Basic
 * Description: First-party Basic account registration and standalone educational calculators.
 * Version: 0.2.0
 * Requires PHP: 7.4
 */
namespace OptionsCrafted\Basic;

defined( 'ABSPATH' ) || exit;

const SHORTCODE = 'optionscrafted_basic';
const SIGNUP = 'oc_basic_signup';

require_once __DIR__ . '/pilot.php';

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
    return is_string( $value ) && in_array( $value, array( 'book', 'newsletter', 'article' ), true ) ? $value : 'direct';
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
    $case = article_case( request_value( $_GET, 'case' ) );
    $source = source( request_value( $_GET, 'from' ) );
    $entry = $case ? entry_url( $page_url, $source, $case ) : $page_url;
    $newsletter = home_url( '/free-newsletter/' );
    if ( is_user_logged_in() ) {
        $instrument = $case && metrics_enabled() && 'activated' === get_user_meta( get_current_user_id(), PILOT_STATE, true );
        $data = $case ? ' data-oc-case="' . esc_attr( $case ) . '"' : '';
        if ( $instrument ) {
            $data .= ' data-oc-metrics="' . esc_url( admin_url( 'admin-ajax.php' ) ) . '" data-oc-nonce="' . esc_attr( wp_create_nonce( PILOT_ACTION ) ) . '"';
        }
        return '<section aria-label="OptionsCrafted Basic"><h2>Your Basic tools</h2>'
            . '<div data-oc-basic-tools data-oc-newsletter="' . esc_url( $newsletter ) . '"' . $data . '></div><noscript>Enable JavaScript to use the calculators.</noscript>'
            . '<p><a href="' . esc_url( wp_logout_url( $page_url ) ) . '">Sign out</a></p></section>';
    }

    $status = request_value( $_GET, 'basic-status' );
    $notices = array(
        'check-email' => 'Request received. If this is a new address, check your inbox for the link to set your password. Already registered? Sign in or use Reset password below.',
        'recovery-sent' => 'If an account exists for that address, check your inbox for the password reset link.',
        'invalid'     => 'Enter a valid email address and try again.',
        'retry'       => 'The form expired. Reload this page and try again.',
    );
    $intro = array(
        'book'       => 'Put the book into practice with the Cash-Secured Put and Covered Call calculators.',
        'newsletter' => 'Try the Cash-Secured Put and Covered Call calculators from the newsletter.',
        'article'    => 'Practice Cash-Secured Puts and Covered Calls with two free manual calculators.',
        'direct'     => 'Practice Cash-Secured Puts and Covered Calls with two free manual calculators.',
    );
    ob_start();
    ?>
    <section aria-label="OptionsCrafted Basic registration">
      <h2>Create a free Basic account</h2>
      <p><?php echo esc_html( $intro[ $source ] ); ?> No payment or brokerage account required.</p>
      <?php if ( $case ) : ?>
        <p><strong>Cash-Secured Put article example:</strong> $30.50 spot, $27.50 strike, $1.25 premium, about 3.5 months. After you sign in, the numbers are already filled in.</p>
      <?php endif; ?>
      <?php if ( isset( $notices[ $status ] ) ) : ?>
        <p role="status"><?php echo esc_html( $notices[ $status ] ); ?></p>
      <?php endif; ?>
      <form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
        <input type="hidden" name="action" value="<?php echo esc_attr( SIGNUP ); ?>">
        <input type="hidden" name="page_id" value="<?php echo esc_attr( $page_id ); ?>">
        <input type="hidden" name="source" value="<?php echo esc_attr( $source ); ?>">
        <input type="hidden" name="case" value="<?php echo esc_attr( $case ); ?>">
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
      <?php wp_login_form( array( 'redirect' => $entry, 'label_username' => 'Email or username', 'remember' => false ) ); ?>
      <p><a href="<?php echo esc_url( wp_lostpassword_url( add_query_arg( 'basic-status', 'recovery-sent', $entry ) ) ); ?>">Reset password</a></p>
    </section>
    <?php
    return ob_get_clean();
} );

function signup_redirect( $page, $source, $status, $case ) {
    wp_safe_redirect( add_query_arg( 'basic-status', $status, entry_url( $page, $source, $case ) ), 303 );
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
        || 'publish' !== $post->post_status || post_password_required( $post ) || ! has_shortcode( $post->post_content, SHORTCODE ) || ! assets_ready() ) {
        wp_die( 'Basic registration is not available.', '', array( 'response' => 400 ) );
    }
    $page = get_permalink( $post );
    $case = article_case( request_value( $_POST, 'case' ) );
    $source = $case ? 'article' : source( request_value( $_POST, 'source' ) );
    if ( ! wp_verify_nonce( request_value( $_POST, '_oc_nonce' ), SIGNUP . '_' . $page_id ) ) {
        signup_redirect( $page, $source, 'retry', $case );
    }

    $email = strtolower( trim( request_value( $_POST, 'email' ) ) );
    if ( strlen( $email ) > 100 || ! is_email( $email ) ) {
        signup_redirect( $page, $source, 'invalid', $case );
    }
    if ( ! allow_signup_attempt() || email_exists( $email ) ) {
        signup_redirect( $page, $source, 'check-email', $case );
    }

    // Do not accept client-supplied roles, passwords, or marketing permissions.
    $login = 'oc_' . strtolower( wp_generate_password( 24, false, false ) );
    $profile = array( 'oc_basic_source' => $source );
    if ( $case ) {
        $profile['_oc_basic_entry_case'] = $case;
        $profile['_oc_basic_entry_page'] = $page_id;
        if ( metrics_enabled() ) {
            $profile[PILOT_STATE] = 'created';
        }
    }
    $id = wp_insert_user( array(
        'user_login'   => $login,
        'user_email'   => $email,
        'user_pass'    => wp_generate_password( 48, true, true ),
        'role'         => 'subscriber',
        'display_name' => 'OptionsCrafted member',
        'meta_input'   => $profile,
    ) );
    if ( ! is_wp_error( $id ) ) {
        $entry = $case ? entry_url( $page, $source, $case ) : $page;
        $message = static function ( $original, $key, $user_login ) use ( $entry ) {
            $set_password = network_site_url(
                'wp-login.php?login=' . rawurlencode( $user_login ) . '&key=' . rawurlencode( $key ) . '&action=rp',
                'login'
            );
            return "Welcome to OptionsCrafted Basic.\n\nSet your password: " . $set_password
                . "\n\nThen sign in with your email address: " . $entry
                . "\n\nIf you didn’t request this account, you can ignore this email.\n";
        };
        $title = static function () { return 'Set your OptionsCrafted Basic password'; };
        add_filter( 'retrieve_password_message', $message, 10, 3 );
        add_filter( 'retrieve_password_title', $title );
        retrieve_password( $login );
        remove_filter( 'retrieve_password_title', $title );
        remove_filter( 'retrieve_password_message', $message, 10 );
    }
    signup_redirect( $page, $source, 'check-email', $case );
} );
