<?php
/**
 * Plugin Name: WC Checkout Conflict Test
 * Description: Test plugin that intentionally triggers a WooCommerce checkout error for QA conflict detection testing.
 * Version: 1.0.0
 */

if (!defined('ABSPATH')) {
    exit;
}

add_action('woocommerce_before_checkout_form', function () {
    error_log('WC Checkout Conflict Test: Simulated conflict on WooCommerce checkout page.');
    wc_add_notice('Simulated checkout conflict from WC Checkout Conflict Test plugin.', 'error');
});

add_action('woocommerce_checkout_process', function () {
    error_log('WC Checkout Conflict Test: Blocked checkout submission.');
    wc_add_notice('Checkout blocked by WC Checkout Conflict Test plugin.', 'error');
});
