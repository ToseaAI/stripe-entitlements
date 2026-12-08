<?php
/**
 * Plugin Name:       WooNinjas QA Connector
 * Plugin URI:        https://wooninjas.com/
 * Description:       Free secure connector between your WordPress site and the WooNinjas QA MCP Server.
 * Version:           1.0.0
 * Author:            WooNinjas
 * Author URI:        https://wooninjas.com/
 * License:           GPL-2.0-or-later
 * Text Domain:       wooninjas-qa-connector
 */

if (!defined('ABSPATH')) {
    exit;
}

define('WNQA_VERSION', '1.0.0');
define('WNQA_PLUGIN_DIR', plugin_dir_path(__FILE__));
define('WNQA_PLUGIN_URL', plugin_dir_url(__FILE__));
define('WNQA_OPTION_TOKEN', 'wnqa_connection_token');
define('WNQA_OPTION_PERMS', 'wnqa_permissions');

/**
 * Plugin Activation Handler
 */
function wnqa_activate() {
    if (!get_option(WNQA_OPTION_TOKEN)) {
        update_option(WNQA_OPTION_TOKEN, wp_generate_password(32, false, false));
    }
    if (!get_option(WNQA_OPTION_PERMS)) {
        update_option(WNQA_OPTION_PERMS, array(
            'read_diagnostics' => true,
            'read_logs'        => true,
            'safe_fixes'       => false,
        ));
    }
}
register_activation_hook(__FILE__, 'wnqa_activate');

/**
 * Bootstrap Plugin
 */
function wnqa_init() {
    require_once WNQA_PLUGIN_DIR . 'includes/class-wnqa-rest.php';
    (new WNQA_Rest())->init();

    if (is_admin()) {
        require_once WNQA_PLUGIN_DIR . 'admin/class-wnqa-admin.php';
        (new WNQA_Admin())->init();
    }
}
add_action('plugins_loaded', 'wnqa_init');
