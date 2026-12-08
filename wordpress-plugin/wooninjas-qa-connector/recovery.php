<?php
/**
 * Standalone Crash Recovery Endpoint for WooNinjas QA Connector.
 * Works even when WordPress is crashing with a PHP fatal/parse error.
 */

header('Content-Type: application/json; charset=utf-8');

$provided = isset($_SERVER['HTTP_X_WOONINJAS_TOKEN']) ? (string) $_SERVER['HTTP_X_WOONINJAS_TOKEN'] : '';
$token_file = __DIR__ . '/.wnqa-token';
$stored = file_exists($token_file) ? trim((string) @file_get_contents($token_file)) : '';

  