<?php
/**
 * REST API Endpoints for WooNinjas QA Connector
 *
 * @package WooNinjas_QA_Connector
 */

if (!defined('ABSPATH')) {
    exit;
}

class WNQA_Rest {

    /**
     * Initialize REST API hooks.
     */
    public function init() {
        add_action('rest_api_init', array($this, 'register_routes'));
    }

    /**
     * Register all REST API routes.
     */
    public function register_routes() {
        register_rest_route('wooninjas-qa/v1', '/status', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_status'),
        ));

        register_rest_route('wooninjas-qa/v1', '/permissions', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_permissions'),
        ));

        register_rest_route('wooninjas-qa/v1', '/disconnect', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'disconnect'),
        ));

        register_rest_route('wooninjas-qa/v1', '/health', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_health'),
        ));

        register_rest_route('wooninjas-qa/v1', '/health/fix', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'health_fix'),
        ));

        register_rest_route('wooninjas-qa/v1', '/logs', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_logs'),
        ));

        register_rest_route('wooninjas-qa/v1', '/logs/fix', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'fix_log_issue'),
        ));

        register_rest_route('wooninjas-qa/v1', '/performance', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_performance'),
        ));

        register_rest_route('wooninjas-qa/v1', '/performance/fix', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'fix_performance'),
        ));

        register_rest_route('wooninjas-qa/v1', '/conflicts', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_conflicts'),
        ));

        register_rest_route('wooninjas-qa/v1', '/conflicts/toggle', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'toggle_plugin'),
        ));

        register_rest_route('wooninjas-qa/v1', '/database', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_database_health'),
        ));

        register_rest_route('wooninjas-qa/v1', '/database/fix', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'fix_database_issue'),
        ));

        register_rest_route('wooninjas-qa/v1', '/links', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'scan_links_and_media'),
        ));

        register_rest_route('wooninjas-qa/v1', '/links/fix', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'fix_links_and_media'),
        ));

        register_rest_route('wooninjas-qa/v1', '/security', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_security_audit'),
        ));

        register_rest_route('wooninjas-qa/v1', '/security/fix', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'fix_security_issue'),
        ));

        register_rest_route('wooninjas-qa/v1', '/helpers', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'list_helpers'),
        ));

        register_rest_route('wooninjas-qa/v1', '/helpers/manage', array(
            'methods'             => 'POST',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'manage_helper'),
        ));

        register_rest_route('wooninjas-qa/v1', '/helpers/results', array(
            'methods'             => 'GET',
            'permission_callback' => array($this, 'verify_token'),
            'callback'            => array($this, 'get_helper_results'),
        ));
    }

    /**
     * Verify connection token from request header.
     *
     * @param WP_REST_Request $request
     * @return true|WP_Error
     */
    public function verify_token(WP_REST_Request $request) {
        $provided = (string) $request->get_header('x-wooninjas-token');
        $stored   = (string) get_option(WNQA_OPTION_TOKEN, '');

        if ($stored === '' || $provided === '' || !hash_equals($stored, $provided)) {
            return new WP_Error('wnqa_unauthorized', __('Invalid or missing WooNinjas QA token.', 'wooninjas-qa-connector'), array('status' => 401));
        }

        return true;
    }

    /**
     * GET /status
     */
    public function get_status() {
        global $wp_version;
        return rest_ensure_response(array(
            'status'            => 'connected',
            'site_url'          => home_url(),
            'site_name'         => get_bloginfo('name'),
            'wordpress_version' => $wp_version,
            'php_version'       => PHP_VERSION,
            'permissions'       => get_option(WNQA_OPTION_PERMS, array()),
        ));
    }

    /**
     * GET /permissions
     */
    public function get_permissions() {
        return rest_ensure_response(array(
            'site_url'    => home_url(),
            'permissions' => get_option(WNQA_OPTION_PERMS, array()),
        ));
    }

    /**
     * POST /disconnect
     */
    public function disconnect() {
        return rest_ensure_response(array(
            'disconnected' => true,
            'site_url'     => home_url(),
        ));
    }

    /**
     * GET /health
     */
    public function get_health() {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_diagnostics'])) {
            return new WP_Error('wnqa_forbidden', __('read_diagnostics permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        return rest_ensure_response($this->gather_health_diagnostics());
    }

    /**
     * POST /health/fix
     */
    public function health_fix(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['safe_fixes'])) {
            return new WP_Error('wnqa_forbidden', __('safe_fixes permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $params = $request->get_json_params();
        $action = isset($params['action']) ? sanitize_text_field((string) $params['action']) : '';

        if ($action === 'trigger_cron') {
            if (function_exists('spawn_cron')) {
                spawn_cron();
            }
            return rest_ensure_response(array('ok' => true, 'action' => 'trigger_cron', 'message' => 'WP-Cron triggered.'));
        }

        if ($action === 'test_email') {
            $admin_email = (string) get_option('admin_email');
            $sent = wp_mail($admin_email, 'WooNinjas QA Test Email', 'Your WordPress site can send emails successfully.');
            return rest_ensure_response(array('ok' => (bool) $sent, 'action' => 'test_email', 'to' => $admin_email));
        }

        return new WP_Error('wnqa_invalid_action', __('Unsupported health fix action.', 'wooninjas-qa-connector'), array('status' => 400));
    }

    /**
     * Gather site health diagnostics data.
     *
     * @return array
     */
    private function gather_health_diagnostics() {
        global $wp_version, $wpdb;
        $memory_limit = (string) ini_get('memory_limit');
        $wp_memory    = defined('WP_MEMORY_LIMIT') ? (string) WP_MEMORY_LIMIT : $memory_limit;
        $php_ok       = version_compare(PHP_VERSION, '8.1.0', '>=');

        $overdue_cron = 0;
        if (function_exists('_get_cron_array')) {
            $crons = _get_cron_array();
            if (is_array($crons)) {
                $cutoff = time() - 300;
                foreach ($crons as $timestamp => $hooks) {
                    if ((int) $timestamp < $cutoff) {
                        $overdue_cron += is_array($hooks) ? count($hooks) : 1;
                    }
                }
            }
        }

        $issues = array();
        if (!$php_ok) {
            $issues[] = array('severity' => 'warning', 'code' => 'outdated_php', 'message' => 'PHP version ' . PHP_VERSION . ' is below recommended 8.1+.');
        }
        if (wp_convert_hr_to_bytes($wp_memory) < 128 * 1024 * 1024) {
            $issues[] = array('severity' => 'warning', 'code' => 'low_memory', 'message' => 'WP_MEMORY_LIMIT (' . $wp_memory . ') is below recommended 128M.');
        }
        if ($overdue_cron > 0) {
            $issues[] = array('severity' => 'warning', 'code' => 'overdue_cron', 'message' => $overdue_cron . ' scheduled WP-Cron task(s) are overdue.');
        }
        if (!is_ssl()) {
            $issues[] = array('severity' => 'info', 'code' => 'no_ssl', 'message' => 'Site is not currently served over HTTPS.');
        }

        return array(
            'site_url'            => home_url(),
            'wordpress_version'   => $wp_version,
            'php_version'         => PHP_VERSION,
            'mysql_version'       => $wpdb ? $wpdb->db_version() : 'unknown',
            'is_ssl'              => is_ssl(),
            'memory_limit'        => $memory_limit,
            'wp_memory_limit'     => $wp_memory,
            'max_execution_time'  => (int) ini_get('max_execution_time'),
            'upload_max_filesize' => (string) ini_get('upload_max_filesize'),
            'wp_debug'            => defined('WP_DEBUG') && WP_DEBUG,
            'wp_debug_log'        => defined('WP_DEBUG_LOG') && WP_DEBUG_LOG,
            'disable_wp_cron'     => defined('DISABLE_WP_CRON') && DISABLE_WP_CRON,
            'overdue_cron_count'  => $overdue_cron,
            'active_plugins'      => count((array) get_option('active_plugins', array())),
            'issues'              => $issues,
        );
    }

    /**
     * REST API Callback: GET /logs
     */
    public function get_logs(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_logs'])) {
            return new WP_Error('wnqa_forbidden', __('read_logs permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $log_path = (defined('WP_DEBUG_LOG') && is_string(WP_DEBUG_LOG) && WP_DEBUG_LOG !== '')
            ? WP_DEBUG_LOG
            : WP_CONTENT_DIR . '/debug.log';

        if (!file_exists($log_path) || !is_readable($log_path)) {
            return rest_ensure_response(array(
                'log_exists' => false,
                'log_path'   => $log_path,
                'entries'    => array(),
                'summary'    => array('fatal' => 0, 'warning' => 0, 'notice' => 0, 'other' => 0, 'culprits' => array()),
            ));
        }

        $max_lines = max(10, min(500, (int) ($request->get_param('lines') ?: 100)));
        $severity_filter = strtolower(sanitize_text_field((string) ($request->get_param('severity') ?: 'all')));
        $search_filter   = strtolower(sanitize_text_field((string) ($request->get_param('search') ?: '')));

        $all_lines = @file($log_path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!is_array($all_lines)) {
            $all_lines = array();
        }
        $slice = array_slice($all_lines, -$max_lines);

        $entries  = array();
        $summary  = array('fatal' => 0, 'warning' => 0, 'notice' => 0, 'other' => 0);
        $culprits = array();

        foreach ($slice as $line) {
            $lower = strtolower($line);
            $sev = 'other';
            if (strpos($lower, 'fatal error') !== false || strpos($lower, 'uncaught') !== false || strpos($lower, 'parse error') !== false) {
                $sev = 'fatal';
            } elseif (strpos($lower, 'warning') !== false) {
                $sev = 'warning';
            } elseif (strpos($lower, 'notice') !== false || strpos($lower, 'deprecated') !== false) {
                $sev = 'notice';
            }

            if ($severity_filter !== 'all' && $sev !== $severity_filter) {
                continue;
            }
            if ($search_filter !== '' && strpos($lower, $search_filter) === false) {
                continue;
            }

            $summary[$sev]++;
            $culprit = null;
            if (preg_match('#wp-content/(plugins|themes)/([^/\\\\]+)#i', $line, $m)) {
                $culprit = $m[1] . '/' . $m[2];
                $culprits[$culprit] = ($culprits[$culprit] ?? 0) + 1;
            }

            $entries[] = array(
                'severity' => $sev,
                'culprit'  => $culprit,
                'raw'      => $line,
            );
        }

        arsort($culprits);
        return rest_ensure_response(array(
            'log_exists'           => true,
            'log_path'             => $log_path,
            'log_size_bytes'       => (int) @filesize($log_path),
            'total_lines_returned' => count($entries),
            'summary'              => array_merge($summary, array('culprits' => $culprits)),
            'entries'              => $entries,
        ));
    }

    /**
     * REST API Callback: POST /logs/fix
     */
    public function fix_log_issue(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['safe_fixes'])) {
            return new WP_Error('wnqa_forbidden', __('safe_fixes permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $params = $request->get_json_params();
        $action = isset($params['action']) ? sanitize_text_field((string) $params['action']) : '';

        if ($action === 'clear_log') {
            $log_path = (defined('WP_DEBUG_LOG') && is_string(WP_DEBUG_LOG) && WP_DEBUG_LOG !== '')
                ? WP_DEBUG_LOG
                : WP_CONTENT_DIR . '/debug.log';
            if (file_exists($log_path) && is_writable($log_path)) {
                @file_put_contents($log_path, '');
                return rest_ensure_response(array('ok' => true, 'action' => 'clear_log', 'message' => 'Debug log cleared.'));
            }
            return new WP_Error('wnqa_log_not_writable', 'Debug log file does not exist or is not writable.', array('status' => 400));
        }

        if ($action === 'disable_plugin') {
            $slug = isset($params['plugin_slug']) ? sanitize_text_field((string) $params['plugin_slug']) : '';
            if ($slug === '' || $slug === 'wooninjas-qa-connector') {
                return new WP_Error('wnqa_invalid_plugin', 'Invalid or protected plugin slug.', array('status' => 400));
            }
            if (!function_exists('deactivate_plugins')) {
                require_once ABSPATH . 'wp-admin/includes/plugin.php';
            }
            $active = (array) get_option('active_plugins', array());
            foreach ($active as $plugin_file) {
                if (strpos($plugin_file, $slug . '/') === 0 || $plugin_file === $slug . '.php') {
                    deactivate_plugins($plugin_file);
                    return rest_ensure_response(array('ok' => true, 'action' => 'disable_plugin', 'deactivated' => $plugin_file));
                }
            }
            return new WP_Error('wnqa_plugin_not_found', 'Active plugin matching slug not found: ' . $slug, array('status' => 404));
        }

        return new WP_Error('wnqa_invalid_action', 'Unsupported log fix action.', array('status' => 400));
    }

    /**
     * REST API Callback: GET /performance
     */
    public function get_performance(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_diagnostics'])) {
            return new WP_Error('wnqa_forbidden', __('read_diagnostics permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        global $wpdb;

        $page_url = trim((string) ($request->get_param('page_url') ?: ''));
        if ($page_url !== '' && strpos($page_url, 'http') !== 0) {
            $page_url = home_url('/' . ltrim($page_url, '/'));
        }
        $target_url = $page_url !== '' ? $page_url : home_url('/');
        $scan_all   = filter_var($request->get_param('scan_all'), FILTER_VALIDATE_BOOLEAN);

        // 1. Target page TTFB & caching headers
        $start    = microtime(true);
        $response = wp_remote_get($target_url, array('timeout' => 15, 'sslverify' => false));
        $ttfb_ms  = (int) round((microtime(true) - $start) * 1000);
        $page_kb  = 0;
        $cache_headers = array();
        if (!is_wp_error($response)) {
            $body    = wp_remote_retrieve_body($response);
            $page_kb = round(strlen($body) / 1024, 2);
            foreach (array('cache-control', 'x-cache', 'cf-cache-status', 'x-litespeed-cache') as $h) {
                $val = wp_remote_retrieve_header($response, $h);
                if (!empty($val)) {
                    $cache_headers[$h] = $val;
                }
            }
        }

        $pages_tested = array();
        $perf_page    = max(1, (int) ($request->get_param('page') ?: 1));
        $perf_has_more = false;
        if ($scan_all) {
            $targets = $perf_page === 1 ? array(array('url' => home_url('/'), 'title' => 'Homepage')) : array();
            $seen    = $perf_page === 1 ? array(home_url('/') => true) : array();
            $per_page = $perf_page === 1 ? 9 : 10;
            $published = get_posts(array(
                'post_type'      => array('page', 'post'),
                'post_status'    => 'publish',
                'posts_per_page' => $per_page,
                'paged'          => $perf_page,
                'orderby'        => 'date',
                'order'          => 'DESC',
            ));
            $perf_has_more = count($published) === $per_page;
            foreach ($published as $p) {
                $link = get_permalink($p->ID);
                if ($link && empty($seen[$link])) {
                    $seen[$link] = true;
                    $targets[] = array('url' => $link, 'title' => $p->post_title ?: '(No title)');
                }
            }
            foreach ($targets as $t) {
                $s = microtime(true);
                $r = wp_remote_get($t['url'], array('timeout' => 10, 'sslverify' => false));
                $ms = (int) round((microtime(true) - $s) * 1000);
                $pages_tested[] = array(
                    'title'   => $t['title'],
                    'url'     => $t['url'],
                    'status'  => is_wp_error($r) ? 0 : (int) wp_remote_retrieve_response_code($r),
                    'ttfb_ms' => $ms,
                    'size_kb' => is_wp_error($r) ? 0 : round(strlen(wp_remote_retrieve_body($r)) / 1024, 2),
                );
            }
            usort($pages_tested, function ($a, $b) {
                return $b['ttfb_ms'] <=> $a['ttfb_ms'];
            });
        }

        // 2. Autoloaded options size
        $autoload_bytes = (int) $wpdb->get_var(
            "SELECT SUM(LENGTH(option_value)) FROM {$wpdb->options} WHERE autoload IN ('yes', 'on')"
        );
        $autoload_kb = round($autoload_bytes / 1024, 2);

        // 3. Oversized images (> 300 KB)
        $images = $wpdb->get_results(
            "SELECT ID, post_title FROM {$wpdb->posts} WHERE post_type = 'attachment' AND post_mime_type LIKE 'image/%' ORDER BY ID DESC LIMIT 50"
        );
        $large_images = array();
        if (is_array($images)) {
            foreach ($images as $img) {
                $file = get_attached_file($img->ID);
                if ($file && file_exists($file)) {
                    $size_kb = round(filesize($file) / 1024, 2);
                    if ($size_kb > 300) {
                        $large_images[] = array(
                            'attachment_id' => (int) $img->ID,
                            'title'         => $img->post_title,
                            'size_kb'       => $size_kb,
                            'url'           => wp_get_attachment_url($img->ID),
                        );
                    }
                }
            }
        }
        usort($large_images, function ($a, $b) {
            return $b['size_kb'] <=> $a['size_kb'];
        });
        $large_images = array_slice($large_images, 0, 10);

        $issues = array();
        if ($ttfb_ms > 1000) {
            $issues[] = array('severity' => 'warning', 'code' => 'slow_ttfb', 'message' => "Homepage response took {$ttfb_ms}ms (recommended < 1000ms).");
        }
        if ($autoload_kb > 800) {
            $issues[] = array('severity' => 'warning', 'code' => 'high_autoload', 'message' => "Autoloaded options size is {$autoload_kb} KB (recommended < 800 KB).");
        }
        if (!empty($large_images)) {
            $issues[] = array('severity' => 'info', 'code' => 'oversized_images', 'message' => count($large_images) . ' image(s) over 300 KB found.');
        }

        return rest_ensure_response(array(
            'site_url'            => home_url(),
            'tested_url'          => $target_url,
            'homepage_ttfb_ms'    => $ttfb_ms,
            'homepage_size_kb'    => $page_kb,
            'pages_tested'        => $pages_tested,
            'page'                => $perf_page,
            'has_more'            => $perf_has_more,
            'cache_headers'       => $cache_headers,
            'object_cache'        => function_exists('wp_using_ext_object_cache') && wp_using_ext_object_cache(),
            'autoload_size_kb'    => $autoload_kb,
            'active_plugins'      => (array) get_option('active_plugins', array()),
            'oversized_images'    => $large_images,
            'issues'              => $issues,
        ));
    }

    /**
     * REST API Callback: POST /performance/fix
     */
    public function fix_performance(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['safe_fixes'])) {
            return new WP_Error('wnqa_forbidden', __('safe_fixes permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $params = $request->get_json_params();
        $action = isset($params['action']) ? sanitize_text_field((string) $params['action']) : '';

        if ($action === 'clear_transients') {
            global $wpdb;
            $deleted = $wpdb->query(
                $wpdb->prepare(
                    "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s AND option_value < %d",
                    '_transient_timeout_%',
                    time()
                )
            );
            return rest_ensure_response(array('ok' => true, 'action' => 'clear_transients', 'deleted_expired' => (int) $deleted));
        }

        if ($action === 'optimize_image') {
            $id = isset($params['attachment_id']) ? (int) $params['attachment_id'] : 0;
            $file = $id ? get_attached_file($id) : '';
            if (!$file || !file_exists($file)) {
                return new WP_Error('wnqa_not_found', 'Image attachment not found.', array('status' => 404));
            }
            $editor = wp_get_image_editor($file);
            if (is_wp_error($editor)) {
                return $editor;
            }
            $size = $editor->get_size();
            if (!empty($size['width']) && $size['width'] > 1600) {
                $editor->resize(1600, 1600, false);
            }
            $quality = isset($params['quality']) ? max(10, min(95, (int) $params['quality'])) : 78;
            $editor->set_quality($quality);
            $saved = $editor->save($file);
            if (is_wp_error($saved)) {
                return $saved;
            }
            if (!function_exists('wp_generate_attachment_metadata')) {
                require_once ABSPATH . 'wp-admin/includes/image.php';
            }
            wp_update_attachment_metadata($id, wp_generate_attachment_metadata($id, $file));
            return rest_ensure_response(array(
                'ok'            => true,
                'action'        => 'optimize_image',
                'attachment_id' => $id,
                'new_size_kb'   => round(filesize($file) / 1024, 2),
            ));
        }

        return new WP_Error('wnqa_invalid_action', 'Unsupported performance fix action.', array('status' => 400));
    }

    /**
     * REST API Callback: GET /conflicts
     */
    public function get_conflicts() {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_diagnostics'])) {
            return new WP_Error('wnqa_forbidden', __('read_diagnostics permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        if (!function_exists('get_plugins')) {
            require_once ABSPATH . 'wp-admin/includes/plugin.php';
        }

        global $wp_version;
        $all_plugins    = get_plugins();
        $active_plugins = (array) get_option('active_plugins', array());
        $update_plugins = get_site_transient('update_plugins');
        $updates_map    = (is_object($update_plugins) && !empty($update_plugins->response)) ? $update_plugins->response : array();

        $plugins_report = array();
        $outdated_count = 0;
        $incompat_count = 0;

        foreach ($all_plugins as $plugin_file => $data) {
            $slug         = strpos($plugin_file, '/') !== false ? dirname($plugin_file) : basename($plugin_file, '.php');
            $requires_php = !empty($data['RequiresPHP']) ? (string) $data['RequiresPHP'] : '';
            $requires_wp  = !empty($data['RequiresWP']) ? (string) $data['RequiresWP'] : '';
            $php_ok       = $requires_php === '' || version_compare(PHP_VERSION, $requires_php, '>=');
            $wp_ok        = $requires_wp === '' || version_compare($wp_version, $requires_wp, '>=');
            $new_version  = isset($updates_map[$plugin_file]->new_version) ? (string) $updates_map[$plugin_file]->new_version : null;

            if ($new_version !== null) {
                $outdated_count++;
            }
            if (!$php_ok || !$wp_ok) {
                $incompat_count++;
            }

            $plugins_report[] = array(
                'slug'             => $slug,
                'name'             => (string) ($data['Name'] ?? $slug),
                'version'          => (string) ($data['Version'] ?? ''),
                'active'           => in_array($plugin_file, $active_plugins, true),
                'requires_php'     => $requires_php ?: null,
                'requires_wp'      => $requires_wp ?: null,
                'php_compatible'   => $php_ok,
                'wp_compatible'    => $wp_ok,
                'update_available' => $new_version,
            );
        }

        $theme         = wp_get_theme();
        $update_themes = get_site_transient('update_themes');
        $theme_slug    = $theme->get_stylesheet();
        $theme_update  = (is_object($update_themes) && isset($update_themes->response[$theme_slug]['new_version']))
            ? (string) $update_themes->response[$theme_slug]['new_version']
            : null;

        return rest_ensure_response(array(
            'site_url'           => home_url(),
            'php_version'        => PHP_VERSION,
            'wordpress_version'  => $wp_version,
            'outdated_plugins'   => $outdated_count,
            'incompatible_count' => $incompat_count,
            'active_theme'       => array(
                'slug'             => $theme_slug,
                'name'             => $theme->get('Name'),
                'version'          => $theme->get('Version'),
                'update_available' => $theme_update,
            ),
            'plugins'            => $plugins_report,
        ));
    }

    /**
     * REST API Callback: POST /conflicts/toggle
     */
    public function toggle_plugin(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['safe_fixes'])) {
            return new WP_Error('wnqa_forbidden', __('safe_fixes permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $params = $request->get_json_params();
        $action = isset($params['action']) ? sanitize_text_field((string) $params['action']) : '';
        $slug   = isset($params['plugin_slug']) ? sanitize_text_field((string) $params['plugin_slug']) : '';

        if ($slug === '' || $slug === 'wooninjas-qa-connector') {
            return new WP_Error('wnqa_invalid_plugin', 'Invalid or protected plugin slug.', array('status' => 400));
        }

        if (!function_exists('get_plugins')) {
            require_once ABSPATH . 'wp-admin/includes/plugin.php';
        }

        $target_file = null;
        foreach (array_keys(get_plugins()) as $plugin_file) {
            if (strpos($plugin_file, $slug . '/') === 0 || $plugin_file === $slug . '.php') {
                $target_file = $plugin_file;
                break;
            }
        }

        if (!$target_file) {
            return new WP_Error('wnqa_plugin_not_found', 'Plugin not found: ' . $slug, array('status' => 404));
        }

        if ($action === 'disable') {
            deactivate_plugins($target_file);
            return rest_ensure_response(array('ok' => true, 'action' => 'disable', 'plugin' => $target_file));
        }

        if ($action === 'enable') {
            $res = activate_plugin($target_file);
            if (is_wp_error($res)) {
                return $res;
            }
            return rest_ensure_response(array('ok' => true, 'action' => 'enable', 'plugin' => $target_file));
        }

        return new WP_Error('wnqa_invalid_action', 'Action must be enable or disable.', array('status' => 400));
    }

    /**
     * REST API Callback: GET /database
     */
    public function get_database_health() {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_diagnostics'])) {
            return new WP_Error('wnqa_forbidden', __('read_diagnostics permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        global $wpdb;

        $tables = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT table_name AS name, ROUND((data_length + index_length) / 1024 / 1024, 2) AS size_mb, table_rows AS rows_count
                 FROM information_schema.TABLES
                 WHERE table_schema = %s
                 ORDER BY (data_length + index_length) DESC
                 LIMIT 10",
                DB_NAME
            ),
            ARRAY_A
        );

        $total_db_mb = (float) $wpdb->get_var(
            $wpdb->prepare(
                "SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) FROM information_schema.TABLES WHERE table_schema = %s",
                DB_NAME
            )
        );

        $revisions       = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_type = 'revision'");
        $auto_drafts     = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_status = 'auto-draft'");
        $trashed_posts   = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_status = 'trash'");
        $spam_comments   = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->comments} WHERE comment_approved = 'spam'");
        $trashed_comm    = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->comments} WHERE comment_approved = 'trash'");
        $orphaned_meta   = (int) $wpdb->get_var("SELECT COUNT(*) FROM {$wpdb->postmeta} pm LEFT JOIN {$wpdb->posts} p ON p.ID = pm.post_id WHERE p.ID IS NULL");
        $expired_trans   = (int) $wpdb->get_var($wpdb->prepare("SELECT COUNT(*) FROM {$wpdb->options} WHERE option_name LIKE %s AND option_value < %d", '_transient_timeout_%', time()));
        $autoload_kb     = round(((int) $wpdb->get_var("SELECT SUM(LENGTH(option_value)) FROM {$wpdb->options} WHERE autoload IN ('yes', 'on')")) / 1024, 2);

        $missed_posts = $wpdb->get_results(
            $wpdb->prepare(
                "SELECT ID, post_title, post_date_gmt FROM {$wpdb->posts} WHERE post_status = 'future' AND post_date_gmt < %s LIMIT 20",
                gmdate('Y-m-d H:i:s')
            ),
            ARRAY_A
        );

        $overdue_cron = 0;
        $overdue_hooks = array();
        if (function_exists('_get_cron_array')) {
            $crons = _get_cron_array();
            if (is_array($crons)) {
                $cutoff = time() - 300;
                foreach ($crons as $timestamp => $hooks) {
                    if ((int) $timestamp < $cutoff && is_array($hooks)) {
                        $overdue_cron += count($hooks);
                        foreach (array_keys($hooks) as $hook_name) {
                            if (!in_array($hook_name, $overdue_hooks, true)) {
                                $overdue_hooks[] = $hook_name;
                            }
                        }
                    }
                }
            }
        }

        return rest_ensure_response(array(
            'site_url'              => home_url(),
            'total_db_size_mb'      => $total_db_mb,
            'autoload_size_kb'      => $autoload_kb,
            'top_tables'            => $tables ?: array(),
            'bloat_counts'          => array(
                'post_revisions'    => $revisions,
                'auto_drafts'       => $auto_drafts,
                'trashed_posts'     => $trashed_posts,
                'spam_comments'     => $spam_comments,
                'trashed_comments'  => $trashed_comm,
                'orphaned_postmeta' => $orphaned_meta,
                'expired_transients'=> $expired_trans,
            ),
            'cron'                  => array(
                'disable_wp_cron'       => defined('DISABLE_WP_CRON') && DISABLE_WP_CRON,
                'overdue_cron_count'    => $overdue_cron,
                'overdue_cron_hooks'    => $overdue_hooks,
                'missed_schedule_posts' => $missed_posts ?: array(),
            ),
        ));
    }

    /**
     * REST API Callback: POST /database/fix
     */
    public function fix_database_issue(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['safe_fixes'])) {
            return new WP_Error('wnqa_forbidden', __('safe_fixes permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $params = $request->get_json_params();
        $action = isset($params['action']) ? sanitize_text_field((string) $params['action']) : '';
        global $wpdb;

        if ($action === 'clean_bloat') {
            $deleted_trans = (int) $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->options} WHERE option_name LIKE %s AND option_value < %d", '_transient_timeout_%', time()));
            $deleted_meta  = (int) $wpdb->query("DELETE pm FROM {$wpdb->postmeta} pm LEFT JOIN {$wpdb->posts} p ON p.ID = pm.post_id WHERE p.ID IS NULL");
            $deleted_spam  = (int) $wpdb->query("DELETE FROM {$wpdb->comments} WHERE comment_approved IN ('spam', 'trash')");
            $deleted_trash = (int) $wpdb->query("DELETE FROM {$wpdb->posts} WHERE post_status IN ('trash', 'auto-draft')");
            return rest_ensure_response(array(
                'ok'                 => true,
                'action'             => 'clean_bloat',
                'expired_transients' => $deleted_trans,
                'orphaned_postmeta'  => $deleted_meta,
                'spam_trash_comments'=> $deleted_spam,
                'trashed_autodrafts' => $deleted_trash,
            ));
        }

        if ($action === 'repair_cron') {
            if (function_exists('spawn_cron')) {
                spawn_cron();
            }
            $missed = $wpdb->get_col(
                $wpdb->prepare(
                    "SELECT ID FROM {$wpdb->posts} WHERE post_status = 'future' AND post_date_gmt < %s LIMIT 20",
                    gmdate('Y-m-d H:i:s')
                )
            );
            $published = 0;
            if (is_array($missed)) {
                foreach ($missed as $post_id) {
                    wp_publish_post((int) $post_id);
                    $published++;
                }
            }
            return rest_ensure_response(array(
                'ok'              => true,
                'action'          => 'repair_cron',
                'cron_triggered'  => true,
                'published_posts' => $published,
            ));
        }

        if ($action === 'optimize_tables') {
            $tables = $wpdb->get_col($wpdb->prepare("SHOW TABLES LIKE %s", $wpdb->prefix . '%'));
            $optimized = 0;
            if (is_array($tables)) {
                foreach ($tables as $table) {
                    $wpdb->query("OPTIMIZE TABLE `{$table}`");
                    $optimized++;
                }
            }
            return rest_ensure_response(array('ok' => true, 'action' => 'optimize_tables', 'tables_optimized' => $optimized));
        }

        return new WP_Error('wnqa_invalid_action', 'Unsupported database fix action.', array('status' => 400));
    }

    /**
     * REST API Callback: GET /links
     */
    public function scan_links_and_media(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_diagnostics'])) {
            return new WP_Error('wnqa_forbidden', __('read_diagnostics permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $page  = max(1, (int) ($request->get_param('page') ?: 1));
        $posts = get_posts(array(
            'post_type'      => array('page', 'post'),
            'post_status'    => 'publish',
            'posts_per_page' => 20,
            'paged'          => $page,
            'orderby'        => 'date',
            'order'          => 'DESC',
        ));

        $upload_dir     = wp_upload_dir();
        $uploads_base   = !empty($upload_dir['baseurl']) ? $upload_dir['baseurl'] : '';
        $uploads_path   = !empty($upload_dir['basedir']) ? $upload_dir['basedir'] : '';
        $mixed_content  = array();
        $missing_images = array();
        $broken_links   = array();
        $redirects      = array();
        $checked_urls   = array();
        $http_checks    = 0;

        foreach ($posts as $post) {
            $content = (string) $post->post_content;
            if (preg_match_all('/(?:href|src)=["\']([^"\']+)["\']/i', $content, $matches)) {
                foreach ($matches[1] as $url) {
                    $url = trim(stripslashes($url), "\"' ");
                    if ($url === '' || strpos($url, '#') === 0 || strpos($url, 'mailto:') === 0 || strpos($url, 'tel:') === 0 || strpos($url, 'data:') === 0) {
                        continue;
                    }
                    if (is_ssl() && stripos($url, 'http://') === 0) {
                        $mixed_content[] = array(
                            'post_id'    => (int) $post->ID,
                            'post_title' => $post->post_title,
                            'url'        => $url,
                        );
                    }
                    if ($uploads_base && strpos($url, $uploads_base) === 0) {
                        $rel  = substr($url, strlen($uploads_base));
                        $file = $uploads_path . $rel;
                        if (!file_exists($file)) {
                            $missing_images[] = array(
                                'post_id'    => (int) $post->ID,
                                'post_title' => $post->post_title,
                                'url'        => $url,
                            );
                        }
                        continue;
                    }
                    if (stripos($url, 'http') === 0 && !isset($checked_urls[$url]) && $http_checks < 15) {
                        $http_checks++;
                        $res  = wp_remote_head($url, array('timeout' => 5, 'sslverify' => false, 'redirection' => 0));
                        $code = is_wp_error($res) ? 0 : (int) wp_remote_retrieve_response_code($res);
                        $checked_urls[$url] = $code;
                        if ($code >= 300 && $code < 400) {
                            $redirects[] = array(
                                'post_id'    => (int) $post->ID,
                                'post_title' => $post->post_title,
                                'url'        => $url,
                                'status'     => $code,
                                'location'   => (string) wp_remote_retrieve_header($res, 'location'),
                            );
                        } elseif ($code === 0 || $code >= 400) {
                            $broken_links[] = array(
                                'post_id'    => (int) $post->ID,
                                'post_title' => $post->post_title,
                                'url'        => $url,
                                'status'     => $code,
                            );
                        }
                    }
                }
            }
        }

        return rest_ensure_response(array(
            'site_url'       => home_url(),
            'page'           => $page,
            'has_more'       => count($posts) === 20,
            'pages_scanned'  => count($posts),
            'mixed_content'  => $mixed_content,
            'missing_images' => $missing_images,
            'broken_links'   => $broken_links,
            'redirects'      => $redirects,
            'summary'        => array(
                'mixed_content_count'  => count($mixed_content),
                'missing_images_count' => count($missing_images),
                'broken_links_count'   => count($broken_links),
                'redirects_count'      => count($redirects),
            ),
        ));
    }

    /**
     * REST API Callback: POST /links/fix
     */
    public function fix_links_and_media(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['safe_fixes'])) {
            return new WP_Error('wnqa_forbidden', __('safe_fixes permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $params = $request->get_json_params();
        $action = isset($params['action']) ? sanitize_text_field((string) $params['action']) : '';
        global $wpdb;

        if ($action === 'fix_mixed_content') {
            $host = wp_parse_url(home_url(), PHP_URL_HOST);
            $old  = 'http://' . $host;
            $new  = 'https://' . $host;
            $updated = $wpdb->query(
                $wpdb->prepare(
                    "UPDATE {$wpdb->posts} SET post_content = REPLACE(post_content, %s, %s) WHERE post_status = 'publish' AND post_content LIKE %s",
                    $old,
                    $new,
                    '%' . $wpdb->esc_like($old) . '%'
                )
            );
            return rest_ensure_response(array('ok' => true, 'action' => 'fix_mixed_content', 'posts_updated' => (int) $updated));
        }

        if ($action === 'replace_link') {
            $old_url = isset($params['old_url']) ? esc_url_raw((string) $params['old_url']) : '';
            $new_url = isset($params['new_url']) ? esc_url_raw((string) $params['new_url']) : '';
            $post_id = isset($params['post_id']) ? (int) $params['post_id'] : 0;
            if ($old_url === '' || $new_url === '') {
                return new WP_Error('wnqa_invalid_params', 'old_url and new_url are required.', array('status' => 400));
            }
            if ($post_id > 0) {
                $updated = $wpdb->query(
                    $wpdb->prepare(
                        "UPDATE {$wpdb->posts} SET post_content = REPLACE(post_content, %s, %s) WHERE ID = %d",
                        $old_url,
                        $new_url,
                        $post_id
                    )
                );
            } else {
                $updated = $wpdb->query(
                    $wpdb->prepare(
                        "UPDATE {$wpdb->posts} SET post_content = REPLACE(post_content, %s, %s) WHERE post_status = 'publish' AND post_content LIKE %s",
                        $old_url,
                        $new_url,
                        '%' . $wpdb->esc_like($old_url) . '%'
                    )
                );
            }
            return rest_ensure_response(array('ok' => true, 'action' => 'replace_link', 'posts_updated' => (int) $updated));
        }

        return new WP_Error('wnqa_invalid_action', 'Unsupported links fix action.', array('status' => 400));
    }

    /**
     * REST API Callback: GET /security
     */
    public function get_security_audit() {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_diagnostics'])) {
            return new WP_Error('wnqa_forbidden', __('read_diagnostics permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        global $wp_version;
        $locale    = get_locale();
        $cache_key = 'wnqa_checksums_' . $wp_version . '_' . $locale;
        $checksums = get_transient($cache_key);
        if (!is_array($checksums)) {
            $res = wp_remote_get(
                "https://api.wordpress.org/core/checksums/1.0/?version={$wp_version}&locale={$locale}",
                array('timeout' => 10)
            );
            if (!is_wp_error($res) && wp_remote_retrieve_response_code($res) === 200) {
                $data = json_decode(wp_remote_retrieve_body($res), true);
                if (!empty($data['checksums']) && is_array($data['checksums'])) {
                    $checksums = $data['checksums'];
                    set_transient($cache_key, $checksums, HOUR_IN_SECONDS);
                }
            }
        }

        $modified_core = array();
        $missing_core  = array();
        if (is_array($checksums)) {
            foreach ($checksums as $file => $expected_md5) {
                if (strpos($file, 'wp-content/') === 0) {
                    continue;
                }
                $full = ABSPATH . $file;
                if (!file_exists($full)) {
                    $missing_core[] = $file;
                } elseif (md5_file($full) !== $expected_md5) {
                    $modified_core[] = $file;
                }
            }
        }

        // Check for PHP files in uploads
        $upload_dir      = wp_upload_dir();
        $suspicious_php  = array();
        if (!empty($upload_dir['basedir']) && is_dir($upload_dir['basedir'])) {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($upload_dir['basedir'], FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $fileinfo) {
                if (strtolower($fileinfo->getExtension()) === 'php') {
                    $suspicious_php[] = str_replace(ABSPATH, '', $fileinfo->getPathname());
                    if (count($suspicious_php) >= 20) {
                        break;
                    }
                }
            }
        }

        // Admin accounts
        $admins = array();
        foreach (get_users(array('role' => 'administrator')) as $u) {
            $admins[] = array(
                'id'         => (int) $u->ID,
                'username'   => $u->user_login,
                'email'      => $u->user_email,
                'registered' => $u->user_registered,
                'weak_name'  => strtolower($u->user_login) === 'admin',
            );
        }

        // Exposed files
        $exposed = array();
        foreach (array('readme.html', 'wp-config.php~', 'wp-config.bak', '.env') as $f) {
            if (file_exists(ABSPATH . $f)) {
                $exposed[] = $f;
            }
        }
        if (file_exists(WP_CONTENT_DIR . '/debug.log')) {
            $exposed[] = 'wp-content/debug.log';
        }

        return rest_ensure_response(array(
            'site_url'            => home_url(),
            'wordpress_version'   => $wp_version,
            'core_checksums_ok'   => is_array($checksums),
            'modified_core_files' => array_slice($modified_core, 0, 25),
            'missing_core_files'  => array_slice($missing_core, 0, 25),
            'suspicious_uploads'  => $suspicious_php,
            'admin_accounts'      => $admins,
            'exposed_files'       => $exposed,
            'config_checks'       => array(
                'disallow_file_edit' => defined('DISALLOW_FILE_EDIT') && DISALLOW_FILE_EDIT,
                'wp_debug_display'   => defined('WP_DEBUG_DISPLAY') && WP_DEBUG_DISPLAY,
                'is_ssl'             => is_ssl(),
            ),
        ));
    }

    /**
     * REST API Callback: POST /security/fix
     */
    public function fix_security_issue(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['safe_fixes'])) {
            return new WP_Error('wnqa_forbidden', __('safe_fixes permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $params = $request->get_json_params();
        $action = isset($params['action']) ? sanitize_text_field((string) $params['action']) : '';

        if ($action === 'remove_readme') {
            $readme = ABSPATH . 'readme.html';
            if (file_exists($readme) && is_writable($readme)) {
                @unlink($readme);
                return rest_ensure_response(array('ok' => true, 'action' => 'remove_readme', 'message' => 'readme.html removed.'));
            }
            return rest_ensure_response(array('ok' => true, 'action' => 'remove_readme', 'message' => 'readme.html not present or not writable.'));
        }

        if ($action === 'protect_uploads') {
            $upload_dir = wp_upload_dir();
            if (!empty($upload_dir['basedir']) && is_writable($upload_dir['basedir'])) {
                $htaccess = trailingslashit($upload_dir['basedir']) . '.htaccess';
                $rule     = "<Files *.php>\ndeny from all\n</Files>\n";
                @file_put_contents($htaccess, $rule);
                return rest_ensure_response(array('ok' => true, 'action' => 'protect_uploads', 'message' => 'Added PHP execution block in uploads/.htaccess.'));
            }
            return new WP_Error('wnqa_not_writable', 'Uploads directory is not writable.', array('status' => 400));
        }

        return new WP_Error('wnqa_invalid_action', 'Unsupported security fix action.', array('status' => 400));
    }

    /**
     * Helper types supported in Phase 9.
     */
    private function get_helper_types() {
        return array('error_logger', 'query_profiler', 'hook_tracer', 'email_http_logger', 'safe_mode');
    }

    /**
     * Build self-contained MU-plugin PHP code for a helper.
     */
    private function build_helper_code($type, $expires_at, $allowed_plugins = array()) {
        $upload_dir = wp_upload_dir();
        $log_dir    = trailingslashit($upload_dir['basedir']) . 'wnqa-helpers';
        $log_file   = $log_dir . '/' . $type . '.jsonl';
        $exp        = (int) $expires_at;
        $header     = "<?php\n/**\n * WooNinjas QA Diagnostic Helper: {$type}\n * Expires: " . gmdate('c', $exp) . "\n */\nif (!defined('ABSPATH')) exit;\nif (time() > {$exp}) { return; }\n";
        $logger_fn  = "\$wnqa_write = function(\$data) {\n    \$dir = " . var_export($log_dir, true) . ";\n    if (!is_dir(\$dir)) { @mkdir(\$dir, 0755, true); }\n    \$data['ts'] = gmdate('c');\n    \$data['url'] = isset(\$_SERVER['REQUEST_URI']) ? \$_SERVER['REQUEST_URI'] : '';\n    \$data['user_id'] = function_exists('get_current_user_id') ? get_current_user_id() : 0;\n    @file_put_contents(" . var_export($log_file, true) . ", json_encode(\$data) . \"\\n\", FILE_APPEND);\n};\n";

        if ($type === 'error_logger') {
            return $header . $logger_fn . "set_error_handler(function(\$errno, \$errstr, \$errfile, \$errline) use (\$wnqa_write) {\n    \$wnqa_write(['type' => 'php_error', 'errno' => \$errno, 'message' => \$errstr, 'file' => \$errfile, 'line' => \$errline]);\n    return false;\n});\nregister_shutdown_function(function() use (\$wnqa_write) {\n    \$e = error_get_last();\n    if (\$e && in_array(\$e['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) {\n        \$wnqa_write(['type' => 'fatal', 'message' => \$e['message'], 'file' => \$e['file'], 'line' => \$e['line']]);\n    }\n});\n";
        }

        if ($type === 'query_profiler') {
            return $header . $logger_fn . "if (!defined('SAVEQUERIES')) { define('SAVEQUERIES', true); }\n\$wnqa_start = microtime(true);\nregister_shutdown_function(function() use (\$wnqa_write, \$wnqa_start) {\n    global \$wpdb;\n    \$ms = round((microtime(true) - \$wnqa_start) * 1000, 2);\n    if (\$ms > 500) {\n        \$slow = [];\n        if (isset(\$wpdb->queries) && is_array(\$wpdb->queries)) {\n            foreach (\$wpdb->queries as \$q) {\n                if (isset(\$q[1]) && (\$q[1] * 1000) > 20) {\n                    \$slow[] = ['ms' => round(\$q[1] * 1000, 2), 'sql' => substr(\$q[0], 0, 200), 'caller' => \$q[2] ?? ''];\n                }\n            }\n        }\n        \$wnqa_write(['type' => 'slow_request', 'duration_ms' => \$ms, 'query_count' => isset(\$wpdb->num_queries) ? \$wpdb->num_queries : 0, 'slow_queries' => array_slice(\$slow, 0, 10)]);\n    }\n});\n";
        }

        if ($type === 'hook_tracer') {
            return $header . $logger_fn . "add_action('wp_footer', function() use (\$wnqa_write) {\n    global \$wp_filter;\n    \$hooks = [];\n    foreach (['init', 'wp_enqueue_scripts', 'template_redirect', 'woocommerce_before_checkout_form'] as \$h) {\n        if (isset(\$wp_filter[\$h])) {\n            \$hooks[\$h] = count(\$wp_filter[\$h]->callbacks);\n        }\n    }\n    \$wnqa_write(['type' => 'hook_snapshot', 'hooks' => \$hooks]);\n});\n";
        }

        if ($type === 'email_http_logger') {
            return $header . $logger_fn . "add_action('wp_mail_failed', function(\$err) use (\$wnqa_write) {\n    \$wnqa_write(['type' => 'mail_failed', 'error' => is_wp_error(\$err) ? \$err->get_error_message() : 'unknown']);\n});\nadd_action('http_api_debug', function(\$response, \$context, \$class, \$args, \$url) use (\$wnqa_write) {\n    \$code = is_wp_error(\$response) ? 0 : wp_remote_retrieve_response_code(\$response);\n    if (\$code === 0 || \$code >= 400) {\n        \$wnqa_write(['type' => 'http_error', 'target_url' => \$url, 'status' => \$code, 'error' => is_wp_error(\$response) ? \$response->get_error_message() : '']);\n    }\n}, 10, 5);\n";
        }

        // safe_mode
        $allowed_export = var_export(array_values((array) $allowed_plugins), true);
        return $header . "add_filter('option_active_plugins', function(\$plugins) {\n    if (empty(\$_GET['wnqa_safe_mode']) && empty(\$_COOKIE['wnqa_safe_mode'])) { return \$plugins; }\n    \$allowed = {$allowed_export};\n    return array_values(array_filter(\$plugins, function(\$p) use (\$allowed) {\n        if (strpos(\$p, 'wooninjas-qa-connector/') === 0) return true;\n        foreach (\$allowed as \$slug) { if (strpos(\$p, \$slug . '/') === 0 || \$p === \$slug . '.php') return true; }\n        return false;\n    }));\n});\n";
    }

    /**
     * REST API Callback: GET /helpers
     */
    public function list_helpers() {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_diagnostics'])) {
            return new WP_Error('wnqa_forbidden', __('read_diagnostics permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $mu_dir     = defined('WPMU_PLUGIN_DIR') ? WPMU_PLUGIN_DIR : WP_CONTENT_DIR . '/mu-plugins';
        $upload_dir = wp_upload_dir();
        $log_dir    = trailingslashit($upload_dir['basedir']) . 'wnqa-helpers';
        $items      = array();

        foreach ($this->get_helper_types() as $type) {
            $mu_file  = trailingslashit($mu_dir) . 'wnqa-helper-' . $type . '.php';
            $log_file = trailingslashit($log_dir) . $type . '.jsonl';
            $items[]  = array(
                'helper'    => $type,
                'installed' => file_exists($mu_file),
                'has_logs'  => file_exists($log_file),
                'log_bytes' => file_exists($log_file) ? (int) filesize($log_file) : 0,
            );
        }

        return rest_ensure_response(array('site_url' => home_url(), 'helpers' => $items));
    }

    /**
     * REST API Callback: POST /helpers/manage
     */
    public function manage_helper(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['safe_fixes'])) {
            return new WP_Error('wnqa_forbidden', __('safe_fixes permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $params = $request->get_json_params();
        $action = isset($params['action']) ? sanitize_text_field((string) $params['action']) : '';
        $helper = isset($params['helper']) ? sanitize_text_field((string) $params['helper']) : '';
        $mu_dir = defined('WPMU_PLUGIN_DIR') ? WPMU_PLUGIN_DIR : WP_CONTENT_DIR . '/mu-plugins';

        if ($action === 'remove_all') {
            $removed = array();
            foreach ($this->get_helper_types() as $type) {
                $mu_file = trailingslashit($mu_dir) . 'wnqa-helper-' . $type . '.php';
                if (file_exists($mu_file)) {
                    @unlink($mu_file);
                    $removed[] = $type;
                }
            }
            return rest_ensure_response(array('ok' => true, 'action' => 'remove_all', 'removed' => $removed));
        }

        if (!in_array($helper, $this->get_helper_types(), true)) {
            return new WP_Error('wnqa_invalid_helper', 'Invalid helper type.', array('status' => 400));
        }

        $mu_file = trailingslashit($mu_dir) . 'wnqa-helper-' . $helper . '.php';

        if ($action === 'remove') {
            if (file_exists($mu_file)) {
                @unlink($mu_file);
            }
            return rest_ensure_response(array('ok' => true, 'action' => 'remove', 'helper' => $helper));
        }

        if ($action === 'install') {
            if (!is_dir($mu_dir)) {
                @mkdir($mu_dir, 0755, true);
            }
            $ttl_hours  = isset($params['ttl_hours']) ? max(1, min(168, (int) $params['ttl_hours'])) : 24;
            $expires_at = time() + ($ttl_hours * 3600);
            $allowed    = isset($params['allowed_plugins']) && is_array($params['allowed_plugins']) ? $params['allowed_plugins'] : array();
            $code       = $this->build_helper_code($helper, $expires_at, $allowed);
            if (@file_put_contents($mu_file, $code) === false) {
                return new WP_Error('wnqa_write_failed', 'Could not write MU-plugin file.', array('status' => 500));
            }
            return rest_ensure_response(array(
                'ok'         => true,
                'action'     => 'install',
                'helper'     => $helper,
                'expires_at' => gmdate('c', $expires_at),
            ));
        }

        return new WP_Error('wnqa_invalid_action', 'Action must be install, remove, or remove_all.', array('status' => 400));
    }

    /**
     * REST API Callback: GET /helpers/results
     */
    public function get_helper_results(WP_REST_Request $request) {
        $perms = (array) get_option(WNQA_OPTION_PERMS, array());
        if (empty($perms['read_diagnostics'])) {
            return new WP_Error('wnqa_forbidden', __('read_diagnostics permission is disabled.', 'wooninjas-qa-connector'), array('status' => 403));
        }

        $helper     = sanitize_text_field((string) ($request->get_param('helper') ?: ''));
        $upload_dir = wp_upload_dir();
        $log_dir    = trailingslashit($upload_dir['basedir']) . 'wnqa-helpers';
        $types      = ($helper !== '' && in_array($helper, $this->get_helper_types(), true)) ? array($helper) : $this->get_helper_types();
        $results    = array();

        foreach ($types as $type) {
            $log_file = trailingslashit($log_dir) . $type . '.jsonl';
            if (!file_exists($log_file)) {
                continue;
            }
            $lines = @file($log_file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            if (!is_array($lines)) {
                continue;
            }
            $slice   = array_slice($lines, -50);
            $decoded = array();
            foreach ($slice as $line) {
                $item = json_decode($line, true);
                if (is_array($item)) {
                    $decoded[] = $item;
                }
            }
            $results[$type] = $decoded;
        }

        return rest_ensure_response(array('site_url' => home_url(), 'results' => $results));
    }
}
