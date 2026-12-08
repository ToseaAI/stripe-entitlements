<?php
/**
 * Admin Settings Page Template
 *
 * @package WooNinjas_QA_Connector
 */

defined('ABSPATH') || exit;
?>
<div class="wrap wn_wrap wooninjas_addon">
    <div id="icon-options-general" class="icon32"></div>
    <h1 class="wn_ldceu_heading"><?php esc_html_e('WooNinjas QA Connector', 'wooninjas-qa-connector'); ?></h1>

    <div class="wn-ldceu-nav-wrapper">
        <a href="<?php echo esc_url(admin_url('admin.php?page=wooninjas-qa')); ?>" class="nav-tab nav-tab-active">
            <i class="dashicons dashicons-admin-settings" aria-hidden="true"></i>
            <?php esc_html_e('General Settings', 'wooninjas-qa-connector'); ?>
        </a>
    </div>

    <div class="wrap wn-ld-ceu-setting wn_wrap wn--ldceu-sttg-panel">
        <form method="post">
            <?php wp_nonce_field('wnqa_settings_nonce'); ?>
            <h2 class="wn-ld-ceu-subtitle"><?php esc_html_e('General Settings', 'wooninjas-qa-connector'); ?></h2>

            <table class="form-table">
                <!-- Site URL -->
                <tr>
                    <th scope="row" class="wn-qst-mrk">
                        <label>
                            <?php esc_html_e('Site URL', 'wooninjas-qa-connector'); ?>
                            <i class="fas fa-question"></i>
                        </label>
                        <p class="description">
                            <?php esc_html_e('The site URL used to connect with the WooNinjas QA MCP Server.', 'wooninjas-qa-connector'); ?>
                        </p>
                    </th>
                    <td>
                        <div class="woo-ld-ceus-shortcode">
                            <code id="wnqa-site-url"><?php echo esc_html(home_url()); ?></code>
                            <button class="btn" type="button" data-copytarget="#wnqa-site-url" title="<?php esc_attr_e('Copy', 'wooninjas-qa-connector'); ?>">
                                <span class="dashicons dashicons-admin-page"></span>
                            </button>
                        </div>
                    </td>
                </tr>

                <!-- Connection Token -->
                <tr>
                    <th scope="row" class="wn-qst-mrk">
                        <label>
                            <?php esc_html_e('Connection Token', 'wooninjas-qa-connector'); ?>
                            <i class="fas fa-question"></i>
                        </label>
                        <p class="description">
                            <?php esc_html_e('The secret token used in the X-WooNinjas-Token request header to authenticate MCP requests.', 'wooninjas-qa-connector'); ?>
                        </p>
                    </th>
                    <td>
                        <div class="woo-ld-ceus-shortcode">
                            <code id="wnqa-token"><?php echo esc_html($token); ?></code>
                            <button class="btn" type="button" data-copytarget="#wnqa-token" title="<?php esc_attr_e('Copy', 'wooninjas-qa-connector'); ?>">
                                <span class="dashicons dashicons-admin-page"></span>
                            </button>
                        </div>
                        <div style="margin-top: 10px;">
                            <label style="cursor: pointer; font-size: 13px; color: #555;">
                                <input name="wnqa_regenerate_token" type="checkbox" value="1" style="vertical-align: middle;">
                                <span><?php esc_html_e('Regenerate token on save', 'wooninjas-qa-connector'); ?></span>
                            </label>
                        </div>
                    </td>
                </tr>

                <!-- Read Diagnostics -->
                <tr>
                    <th scope="row" class="wn-qst-mrk">
                        <label>
                            <?php esc_html_e('Read Site Health & Diagnostics', 'wooninjas-qa-connector'); ?>
                            <i class="fas fa-question"></i>
                        </label>
                        <p class="description">
                            <?php esc_html_e('Allow the WooNinjas QA MCP Server to read WordPress site health and diagnostics.', 'wooninjas-qa-connector'); ?>
                        </p>
                    </th>
                    <td>
                        <label>
                            <input name="perm_read_diagnostics" type="checkbox" value="1" <?php checked(!empty($perms['read_diagnostics'])); ?>>
                        </label>
                    </td>
                </tr>

                <!-- Read Error & Debug Logs -->
                <tr>
                    <th scope="row" class="wn-qst-mrk">
                        <label>
                            <?php esc_html_e('Read Error & Debug Logs', 'wooninjas-qa-connector'); ?>
                            <i class="fas fa-question"></i>
                        </label>
                        <p class="description">
                            <?php esc_html_e('Allow the WooNinjas QA MCP Server to inspect error and debug logs.', 'wooninjas-qa-connector'); ?>
                        </p>
                    </th>
                    <td>
                        <label>
                            <input name="perm_read_logs" type="checkbox" value="1" <?php checked(!empty($perms['read_logs'])); ?>>
                        </label>
                    </td>
                </tr>

                <!-- Allow Safe Fixes -->
                <tr>
                    <th scope="row" class="wn-qst-mrk">
                        <label>
                            <?php esc_html_e('Allow Safe Fixes', 'wooninjas-qa-connector'); ?>
                            <i class="fas fa-question"></i>
                        </label>
                        <p class="description">
                            <?php esc_html_e('Allow safe automated fixes (such as triggering overdue WP-Cron or testing email delivery).', 'wooninjas-qa-connector'); ?>
                        </p>
                    </th>
                    <td>
                        <label>
                            <input name="perm_safe_fixes" type="checkbox" value="1" <?php checked(!empty($perms['safe_fixes'])); ?>>
                        </label>
                    </td>
                </tr>
            </table>

            <div class="submit">
                <input type="submit" name="wnqa_save_settings" class="button-primary" value="<?php esc_attr_e('Save Settings', 'wooninjas-qa-connector'); ?>">
            </div>
        </form>
    </div>
</div>
