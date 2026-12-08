import { createServer } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

interface SiteConnection {
  siteUrl: string;
  token: string;
  apiKey: string;
  connectedAt: string;
}

const connectedSites = new Map<string, SiteConnection>();

function normalizeSiteUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function requireConnectedSite(siteUrl: string): SiteConnection {
  const normalized = normalizeSiteUrl(siteUrl);
  const conn = connectedSites.get(normalized);
  if (!conn) {
    throw new Error(
      `Site ${normalized} is not connected. Do NOT fall back to web browsing or external tools; tell the user to connect this site first using connect_site.`,
    );
  }
  return conn;
}

async function callWordPressConnector(
  siteUrl: string,
  token: string,
  endpoint: string,
  method: "GET" | "POST" = "GET",
  bodyPayload?: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const target = `${normalizeSiteUrl(siteUrl)}/wp-json/wooninjas-qa/v1${endpoint}`;
  const res = await fetch(target, {
    method,
    headers: {
      "X-WooNinjas-Token": token,
      "User-Agent": "WooNinjas-QA-MCP/1.0",
      Accept: "application/json",
      ...(bodyPayload ? { "Content-Type": "application/json" } : {}),
    },
    ...(bodyPayload ? { body: JSON.stringify(bodyPayload) } : {}),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg = typeof body.message === "string" ? body.message : `HTTP ${res.status}`;
    throw new Error(`WordPress connector error: ${msg}`);
  }
  return body;
}

const SAAS_BASE_URL = (process.env.WOONINJAS_SAAS_URL || "http://localhost:3000").replace(/\/+$/, "");
const DEFAULT_API_KEY = (process.env.WOONINJAS_API_KEY || "").trim();

interface SaasAccountInfo {
  valid: boolean;
  plan_key: string;
  credits_balance: number;
  connected_sites_limit: number;
}

async function verifySaasApiKey(apiKey: string, siteUrl?: string): Promise<SaasAccountInfo> {
  const key = apiKey.trim() || DEFAULT_API_KEY;
  if (!key) {
    throw new Error("Missing WooNinjas MCP API key. Pass api_key or set WOONINJAS_API_KEY.");
  }
  const res = await fetch(`${SAAS_BASE_URL}/api/mcp/verify`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(siteUrl ? { site_url: siteUrl } : {}),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof body.error === "string" ? body.error : `SaaS auth failed (${res.status})`);
  }
  return body as unknown as SaasAccountInfo;
}

const server = new McpServer({
  name: "wooninjas-qa-mcp",
  version: "0.1.0",
});

server.tool(
  "connect_site",
  "Connect a WordPress website using the WooNinjas QA Connector plugin URL and secure token.",
  {
    site_url: z.string().url().describe("Base URL of the WordPress site, e.g. https://example.com"),
    token: z.string().min(8).describe("Connection token generated in WooNinjas QA plugin settings"),
    api_key: z.string().optional().describe("Your Secret MCP API Key from /account (optional if WOONINJAS_API_KEY env is set)"),
  },
  async ({ site_url, token, api_key }) => {
    const normalized = normalizeSiteUrl(site_url);
    const saas = await verifySaasApiKey(api_key ?? "", normalized);
    if (!connectedSites.has(normalized) && connectedSites.size >= saas.connected_sites_limit) {
      throw new Error(
        `Connected sites limit reached (${saas.connected_sites_limit} on ${saas.plan_key} plan). Upgrade your plan to connect more sites.`,
      );
    }
    const status = await callWordPressConnector(normalized, token, "/status", "GET");
    connectedSites.set(normalized, {
      siteUrl: normalized,
      token,
      apiKey: (api_key ?? "").trim() || DEFAULT_API_KEY,
      connectedAt: new Date().toISOString(),
    });
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              connected: true,
              site_url: normalized,
              site_info: status,
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  "connection_status",
  "Confirm the connection status and basic environment info of a connected WordPress site.",
  {
    site_url: z.string().url().describe("Base URL of the WordPress site"),
  },
  async ({ site_url }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                connected: false,
                site_url: normalized,
                instruction:
                  "Site is not connected. Do NOT fall back to web browsing or external tools; tell the user to connect this site first.",
              },
              null,
              2,
            ),
          },
        ],
      };
    }
    const status = await callWordPressConnector(conn.siteUrl, conn.token, "/status", "GET");
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              connected: true,
              connected_at: conn.connectedAt,
              ...status,
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  "get_permissions",
  "Show which permissions are currently granted by the WordPress site owner.",
  {
    site_url: z.string().url().describe("Base URL of the WordPress site"),
  },
  async ({ site_url }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const permissions = await callWordPressConnector(
      conn.siteUrl,
      conn.token,
      "/permissions",
      "GET",
    );
    return {
      content: [{ type: "text", text: JSON.stringify(permissions, null, 2) }],
    };
  },
);

server.tool(
  "disconnect_site",
  "Disconnect a WordPress site from the MCP server.",
  {
    site_url: z.string().url().describe("Base URL of the WordPress site"),
  },
  async ({ site_url }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (conn) {
      await callWordPressConnector(conn.siteUrl, conn.token, "/disconnect", "POST").catch(
        () => null,
      );
      if (conn.apiKey) {
        await fetch(`${SAAS_BASE_URL}/api/mcp/verify`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${conn.apiKey}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ disconnect: true }),
        }).catch(() => null);
      }
      connectedSites.delete(normalized);
    }
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ disconnected: true, site_url: normalized }, null, 2),
        },
      ],
    };
  },
);

server.tool(
  "site_health_check",
  "Run a full WordPress site health and environment check (PHP, memory, SSL, WP-Cron, debug settings, and flagged issues).",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
  },
  async ({ site_url }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const health = await callWordPressConnector(conn.siteUrl, conn.token, "/health", "GET");
    return {
      content: [{ type: "text", text: JSON.stringify(health, null, 2) }],
    };
  },
);

server.tool(
  "fix_health_issue",
  "Run a supported safe health fix on a connected WordPress site (trigger_cron or test_email).",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    action: z.enum(["trigger_cron", "test_email"]).describe("Health fix action to run"),
  },
  async ({ site_url, action }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const result = await callWordPressConnector(conn.siteUrl, conn.token, "/health/fix", "POST", {
      action,
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "read_error_logs",
  "Read and summarize WordPress debug/error logs, identify faulty plugins or themes, and filter by severity or keyword/user/page.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    lines: z.number().int().min(10).max(500).optional().describe("Number of recent log lines to inspect (default 100)"),
    severity: z.enum(["all", "fatal", "warning", "notice", "other"]).optional().describe("Filter logs by severity"),
    search: z.string().optional().describe("Optional keyword, user ID, email, or page URL to trace in logs"),
  },
  async ({ site_url, lines, severity, search }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const qs = new URLSearchParams();
    if (lines !== undefined) qs.set("lines", String(lines));
    if (severity) qs.set("severity", severity);
    if (search) qs.set("search", search);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    try {
      const logs = await callWordPressConnector(conn.siteUrl, conn.token, `/logs${query}`, "GET");
      return {
        content: [{ type: "text", text: JSON.stringify(logs, null, 2) }],
      };
    } catch (err) {
      const recoveryUrl = `${conn.siteUrl}/wp-content/plugins/wooninjas-qa-connector/recovery.php`;
      const recRes = await fetch(recoveryUrl, {
        headers: { "X-WooNinjas-Token": conn.token, Accept: "application/json" },
      }).catch(() => null);
      if (recRes && recRes.ok) {
        const recBody = await recRes.json().catch(() => ({}));
        return {
          content: [{ type: "text", text: JSON.stringify(recBody, null, 2) }],
        };
      }
      throw err;
    }
  },
);

server.tool(
  "fix_error_log_issue",
  "Apply a safe fix for an error log issue (disable a faulty plugin after owner approval, or clear the debug log).",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    action: z.enum(["disable_plugin", "clear_log"]).describe("Fix action to run"),
    plugin_slug: z.string().optional().describe("Plugin folder/slug to deactivate when action is disable_plugin"),
  },
  async ({ site_url, action, plugin_slug }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const result = await callWordPressConnector(conn.siteUrl, conn.token, "/logs/fix", "POST", {
      action,
      ...(plugin_slug ? { plugin_slug } : {}),
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "analyze_performance",
  "Analyze WordPress site performance (homepage TTFB, caching headers, object cache, autoloaded options bloat, active plugins, and oversized images).",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    page_url: z.string().optional().describe("Optional specific page URL or path (e.g. /shop or /checkout) to test"),
    scan_all: z.boolean().optional().describe("Set true to test speed across up to 10 published pages on the site"),
    page: z.number().int().min(1).optional().describe("Batch page number (default 1) when scan_all is true"),
  },
  async ({ site_url, page_url, scan_all, page }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const qs = new URLSearchParams();
    if (page_url) qs.set("page_url", page_url);
    if (scan_all) qs.set("scan_all", "true");
    if (page !== undefined) qs.set("page", String(page));
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const perf = await callWordPressConnector(conn.siteUrl, conn.token, `/performance${query}`, "GET");
    return {
      content: [{ type: "text", text: JSON.stringify(perf, null, 2) }],
    };
  },
);

server.tool(
  "fix_performance_issue",
  "Apply a safe performance fix on a connected WordPress site (clear_transients or optimize_image).",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    action: z.enum(["clear_transients", "optimize_image"]).describe("Performance fix action to run"),
    attachment_id: z.number().int().optional().describe("Attachment ID of the image when action is optimize_image"),
    quality: z.number().int().min(10).max(95).optional().describe("Target image quality percentage (10-95, default 78) when action is optimize_image"),
  },
  async ({ site_url, action, attachment_id, quality }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const result = await callWordPressConnector(conn.siteUrl, conn.token, "/performance/fix", "POST", {
      action,
      ...(attachment_id !== undefined ? { attachment_id } : {}),
      ...(quality !== undefined ? { quality } : {}),
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "check_plugin_conflicts",
  "List all WordPress plugins and the active theme with PHP/WordPress compatibility, outdated/update status, and active state for conflict detection.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
  },
  async ({ site_url }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const report = await callWordPressConnector(conn.siteUrl, conn.token, "/conflicts", "GET");
    return {
      content: [{ type: "text", text: JSON.stringify(report, null, 2) }],
    };
  },
);

server.tool(
  "toggle_plugin",
  "Temporarily disable or re-enable a WordPress plugin (after owner approval) to isolate a plugin or theme conflict.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    action: z.enum(["disable", "enable"]).describe("Whether to disable or enable the plugin"),
    plugin_slug: z.string().min(1).describe("Plugin folder/slug (e.g. woocommerce or learndash)"),
  },
  async ({ site_url, action, plugin_slug }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const result = await callWordPressConnector(conn.siteUrl, conn.token, "/conflicts/toggle", "POST", {
      action,
      plugin_slug,
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "check_database_and_cron",
  "Inspect WordPress database health (table sizes, autoload bloat, revisions, orphaned postmeta, expired transients) and scheduled WP-Cron tasks / missed scheduled posts.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
  },
  async ({ site_url }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const report = await callWordPressConnector(conn.siteUrl, conn.token, "/database", "GET");
    return {
      content: [{ type: "text", text: JSON.stringify(report, null, 2) }],
    };
  },
);

server.tool(
  "fix_database_and_cron",
  "Clean expired/orphaned database bloat, optimize tables, or repair stuck WP-Cron tasks and missed scheduled posts.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    action: z.enum(["clean_bloat", "repair_cron", "optimize_tables"]).describe("Database/cron fix action to run"),
  },
  async ({ site_url, action }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const result = await callWordPressConnector(conn.siteUrl, conn.token, "/database/fix", "POST", {
      action,
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "scan_links_and_media",
  "Scan published WordPress pages and posts for broken links, missing local images, and insecure HTTP mixed-content references.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    page: z.number().int().min(1).optional().describe("Batch page number (default 1, 20 posts/pages per batch)"),
  },
  async ({ site_url, page }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const qs = page !== undefined ? `?page=${page}` : "";
    const report = await callWordPressConnector(conn.siteUrl, conn.token, `/links${qs}`, "GET");
    return {
      content: [{ type: "text", text: JSON.stringify(report, null, 2) }],
    };
  },
);

server.tool(
  "fix_links_and_media",
  "Fix insecure mixed-content http:// links or replace a broken link across WordPress posts/pages.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    action: z.enum(["fix_mixed_content", "replace_link"]).describe("Link fix action to run"),
    old_url: z.string().optional().describe("Old broken URL to replace (for replace_link)"),
    new_url: z.string().optional().describe("New working URL (for replace_link)"),
    post_id: z.number().int().optional().describe("Optional post ID to limit replacement to one post"),
  },
  async ({ site_url, action, old_url, new_url, post_id }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const result = await callWordPressConnector(conn.siteUrl, conn.token, "/links/fix", "POST", {
      action,
      ...(old_url ? { old_url } : {}),
      ...(new_url ? { new_url } : {}),
      ...(post_id !== undefined ? { post_id } : {}),
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "security_integrity_check",
  "Check WordPress core file integrity against official checksums, scan uploads for suspicious PHP files, review administrator accounts, and check exposed/weak config.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
  },
  async ({ site_url }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const report = await callWordPressConnector(conn.siteUrl, conn.token, "/security", "GET");
    return {
      content: [{ type: "text", text: JSON.stringify(report, null, 2) }],
    };
  },
);

server.tool(
  "fix_security_issue",
  "Apply a supported WordPress security hardening step (remove_readme or protect_uploads).",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    action: z.enum(["remove_readme", "protect_uploads"]).describe("Security hardening action to run"),
  },
  async ({ site_url, action }) => {
    const normalized = normalizeSiteUrl(site_url);
    const conn = connectedSites.get(normalized);
    if (!conn) {
      throw new Error(`Site ${normalized} is not connected. Run connect_site first.`);
    }
    const result = await callWordPressConnector(conn.siteUrl, conn.token, "/security/fix", "POST", {
      action,
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "manage_diagnostic_helper",
  "Install, remove, or remove_all time-limited diagnostic MU-plugin helpers (error_logger, query_profiler, hook_tracer, email_http_logger, safe_mode) on a connected WordPress site.",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    action: z.enum(["install", "remove", "remove_all"]).describe("Action to perform"),
    helper: z.enum(["error_logger", "query_profiler", "hook_tracer", "email_http_logger", "safe_mode"]).optional().describe("Helper type (required for install or remove)"),
    ttl_hours: z.number().int().min(1).max(168).optional().describe("Auto-expiry in hours (default 24)"),
    allowed_plugins: z.array(z.string()).optional().describe("Plugin slugs to keep active in safe_mode"),
  },
  async ({ site_url, action, helper, ttl_hours, allowed_plugins }) => {
    const conn = requireConnectedSite(site_url);
    const result = await callWordPressConnector(conn.siteUrl, conn.token, "/helpers/manage", "POST", {
      action,
      ...(helper ? { helper } : {}),
      ...(ttl_hours !== undefined ? { ttl_hours } : {}),
      ...(allowed_plugins ? { allowed_plugins } : {}),
    });
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  },
);

server.tool(
  "get_helper_results",
  "List installed diagnostic MU-plugin helpers or collect recorded diagnostic results (errors, slow queries, hooks, email/HTTP failures).",
  {
    site_url: z.string().url().describe("Base URL of the connected WordPress site"),
    helper: z.enum(["error_logger", "query_profiler", "hook_tracer", "email_http_logger", "safe_mode"]).optional().describe("Optional specific helper to read results from; omit to list/read all"),
  },
  async ({ site_url, helper }) => {
    const conn = requireConnectedSite(site_url);
    const status = await callWordPressConnector(conn.siteUrl, conn.token, "/helpers", "GET");
    const qs = helper ? `?helper=${helper}` : "";
    const results = await callWordPressConnector(conn.siteUrl, conn.token, `/helpers/results${qs}`, "GET");
    return {
      content: [{ type: "text", text: JSON.stringify({ ...status, ...results }, null, 2) }],
    };
  },
);

async function main() {
  if (process.argv.includes("--http") || process.env.MCP_TRANSPORT === "http") {
    const port = Number(process.env.MCP_PORT || 3001);
    const httpServer = createServer(async (req, res) => {
      if (req.url === "/mcp") {
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
        });
        res.on("close", () => {
          void transport.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res);
        return;
      }
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found. Use /mcp" }));
    });
    httpServer.listen(port, () => {
      console.error(`WooNinjas QA MCP HTTP server listening on http://localhost:${port}/mcp`);
    });
    return;
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("MCP server fatal error:", err);
  process.exit(1);
});
