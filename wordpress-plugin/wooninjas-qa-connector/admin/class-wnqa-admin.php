<?php
/**
 * Admin Settings & Assets for WooNinjas QA Connector
 *
 * @package WooNinjas_QA_Connector
 */

if (!defined('ABSPATH')) {
    exit;
}

class WNQA_Admin {

    /**
     * Initialize admin hooks.
     */
    public function init() {
        add_action('admin_enqueue_scripts', array($this, 'enqueue_assets'));
        add_action('admin_menu', array($this, 'register_menu'));
    }

    /**
     * Enqueue admin styles and scripts.
     */
    public function enqueue_assets() {
        if (isset($_GET['page']) && 'wooninjas-qa' === $_GET['page']) {
            wp_enqueue_style('wnqa-admin-css', WNQA_PLUGIN_URL . 'admin/css/admin.css', array(), WNQA_VERSION);
            wp_enqueue_style('wnqa-fontawesome', 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.3.0/css/all.min.css', array(), '6.3.0');
            wp_enqueue_script('wnqa-admin-js', WNQA_PLUGIN_URL . 'admin/js/admin.js', array('jquery'), WNQA_VERSION, true);
        }
    }

    /**
     * Register admin menu page.
     */
    public function register_menu() {
        add_menu_page(
            __('WooNinjas QA Connector', 'wooninjas-qa-connector'),
            __('WooNinjas QA', 'wooninjas-qa-connector'),
            'manage_options',
            'wooninjas-qa',
            array($this, 'render_settings_page'),
            'dashicons-shield-alt',
            80
        );
    }

    /**
     * Handle settings form submission and render view.
     */
    public function render_settings_page() {
        if (!current_user_can('manage_options')) {
            return;
        }

        if (isset($_POST['wnqa_save_settings']) && check_admin_referer('wnqa_settings_nonce')) {
            if (!empty($_POST['wnqa_regenerate_token'])) {
                update_option(WNQA_OPTION_TOKEN, wp_generate_password(32, false, false));
            }

            $perms = array(
                'read_diagnostics' => !empty($_POST['perm_read_diagnostics']),
                'read_logs'        => !empty($_POST['perm_read_logs']),
                'safe_fixes'       => !empty($_POST['perm_safe_fixes']),
            );
            update_option(WNQA_OPTION_PERMS, $perms);

            echo '<div class="updated notice is-dismissible"><p>' . esc_html__('Settings saved.', 'wooninjas-qa-connector') . '</p></div>';
        }

        $token = get_option(WNQA_OPTION_TOKEN, '');
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());

        include WNQA_PLUGIN_DIR . 'admin/partials/settings.php';
    }
}
