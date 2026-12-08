import { NextRequest, NextResponse } from "next/server";
import { getBillingRuntime } from "@/lib/billing-server";
import { getFreeTierConfig } from "@/lib/free-tier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization") ?? "";
  const apiKey =
    authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : (request.headers.get("x-api-key") ?? "").trim();

  if (!apiKey) {
    return NextResponse.json({ error: "Missing MCP API key" }, { status: 401 });
  }

  const runtime = await getBillingRuntime();
  const db = runtime.kernel.database;

  const userRes = await db.query<{
    id: number;
    email: string;
    name: string;
  }>("SELECT id, email, name FROM app_users WHERE api_key = $1", [apiKey]);

  if (userRes.rows.length === 0) {
    return NextResponse.json({ error: "Invalid MCP API key" }, { status: 401 });
  }

  const user = userRes.rows[0];
  const body = (await request.json().catch(() => ({}))) as {
    site_url?: unknown;
    disconnect?: unknown;
  };
  if (body.disconnect === true) {
    await db.query("UPDATE app_users SET wordpress_site_url = NULL WHERE id = $1", [user.id]);
  } else if (typeof body.site_url === "string" && body.site_url.trim()) {
    await db.query("UPDATE app_users SET wordpress_site_url = $1 WHERE id = $2", [
      body.site_url.trim(),
      user.id,
    ]);
  }
  const externalRef = `v1:user:${user.id}`;

  const accountRes = await db.query<{
    id: string;
    plan_key: string;
    subscription_status: string;
    credits_balance: string;
  }>(
    "SELECT id, plan_key, subscription_status, credits_balance::text FROM billing_accounts WHERE external_ref = $1",
    [externalRef],
  );

  const account = accountRes.rows[0];
  let totalAtoms = BigInt(account?.credits_balance ?? "0");
  if (account) {
    const lotsRes = await db.query<{ total: string }>(
      "SELECT coalesce(sum(remaining_credits), 0)::text as total FROM credit_funding_lots WHERE account_id = $1 AND status = 'active' AND (expires_at IS NULL OR expires_at > now())",
      [account.id],
    );
    totalAtoms += BigInt(lotsRes.rows[0]?.total ?? "0");
  }

  const planKey = account?.plan_key ?? "free";
  let connectedSitesLimit = 1;
  if (planKey === "free") {
    const freeTier = await getFreeTierConfig();
    connectedSitesLimit = Number(freeTier.limits?.connected_sites ?? 1);
  } else {
    const planRes = await db.query<{ limits: Record<string, number> | null }>(
      "SELECT limits FROM catalog_plans WHERE key = $1",
      [planKey],
    );
    if (planRes.rows[0]?.limits?.connected_sites !== undefined) {
      connectedSitesLimit = Number(planRes.rows[0].limits.connected_sites);
    }
  }

  return NextResponse.json({
    valid: true,
    user: { id: user.id, email: user.email, name: user.name },
    plan_key: planKey,
    subscription_status: account?.subscription_status ?? "none",
    credits_balance: Number(totalAtoms / 1_000_000n),
    connected_sites_limit: connectedSitesLimit,
  });
}
