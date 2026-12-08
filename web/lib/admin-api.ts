import { createBillingRuntimeFromEnvironment } from "@tosea/stripe-entitlements";

// Lazy-loaded singleton billing runtime for admin operations
let adminRuntimePromise: ReturnType<typeof createBillingRuntimeFromEnvironment> | null = null;

export async function getAdminDatabase() {
  if (!adminRuntimePromise) {
    adminRuntimePromise = createBillingRuntimeFromEnvironment(process.env);
  }
  const runtime = await adminRuntimePromise;
  return runtime.kernel.database;
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : d.toISOString();
  }
  if (typeof val === "number") {
    return new Date(val).toISOString();
  }
  return String(val);
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  return toIso(val);
}

export interface AdminOverviewStats {
  totalCustomers: number;
  activeSubscriptions: number;
  planBreakdown: {
    free: number;
    starter: number;
    pro: number;
    ultra: number;
    other: number;
  };
  totalCreditsInCirculation: string;
  totalPackRevenueUsd: number;
  totalPacksSold: number;
  recentWebhooksCount: number;
}

export interface AdminCustomerSummary {
  id: string;
  externalRef: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  planKey: string;
  planInterval: string | null;
  subscriptionStatus: string;
  creditsBalance: string;
  currentPeriodEnd: string | null;
  activeLotsCount: number;
  createdAt: string;
  updatedAt: string;
  userEmail?: string | null;
  userName?: string | null;
  companyName?: string | null;
  wordpressSiteUrl?: string | null;
  apiKey?: string | null;
}

export interface AdminActivityItem {
  id: string;
  type: "credit_ledger" | "pack_order" | "webhook";
  title: string;
  description: string;
  timestamp: string;
  badge?: string;
  badgeType?: "success" | "warning" | "danger" | "neutral";
}

export async function fetchAdminOverview(): Promise<AdminOverviewStats> {
  const db = await getAdminDatabase();

  const [
    accountsResult,
    activePlansResult,
    creditsResult,
    packsResult,
    webhooksResult,
  ] = await Promise.all([
    db.query<{ count: string }>("SELECT count(*) FROM billing_accounts"),
    db.query<{ plan_key: string; count: string }>(
      "SELECT plan_key, count(*) FROM billing_accounts WHERE subscription_status = 'active' GROUP BY plan_key"
    ),
    db.query<{ total: string }>(
      `SELECT (
        coalesce((SELECT sum(credits_balance) FROM billing_accounts), 0) +
        coalesce((SELECT sum(remaining_credits) FROM credit_funding_lots WHERE status = 'active' AND (expires_at IS NULL OR expires_at > now())), 0)
      ) as total`
    ),
    db.query<{ count: string; total_cents: string }>(
      "SELECT count(*) as count, coalesce(sum(price_amount), 0) as total_cents FROM credit_pack_orders WHERE payment_status = 'paid'"
    ),
    db.query<{ count: string }>(
      "SELECT count(*) as count FROM stripe_webhook_events"
    ),
  ]);

  const planBreakdown = { free: 0, starter: 0, pro: 0, ultra: 0, other: 0 };
  let activeSubsCount = 0;

  for (const row of activePlansResult.rows) {
    const c = parseInt(row.count, 10);
    activeSubsCount += c;
    if (row.plan_key === "starter") planBreakdown.starter = c;
    else if (row.plan_key === "pro") planBreakdown.pro = c;
    else if (row.plan_key === "ultra") planBreakdown.ultra = c;
    else planBreakdown.other += c;
  }

  const totalAtoms = BigInt(creditsResult.rows[0]?.total || "0");
  const wholeCredits = (totalAtoms / 1000000n).toString();

  const totalCents = parseInt(packsResult.rows[0]?.total_cents || "0", 10);

  return {
    totalCustomers: parseInt(accountsResult.rows[0]?.count || "0", 10),
    activeSubscriptions: activeSubsCount,
    planBreakdown,
    totalCreditsInCirculation: wholeCredits,
    totalPackRevenueUsd: totalCents / 100,
    totalPacksSold: parseInt(packsResult.rows[0]?.count || "0", 10),
    recentWebhooksCount: parseInt(webhooksResult.rows[0]?.count || "0", 10),
  };
}

export async function fetchAdminCustomers(): Promise<AdminCustomerSummary[]> {
  const db = await getAdminDatabase();

  const result = await db.query<{
    id: string;
    external_ref: string;
    stripe_customer_id: string | null;
    stripe_subscription_id: string | null;
    plan_key: string;
    plan_interval: string | null;
    subscription_status: string;
    credits_balance: string;
    purchased_credits: string;
    current_period_end: Date | null;
    created_at: Date;
    updated_at: Date;
    active_lots: string;
    user_email: string | null;
    user_name: string | null;
    user_company: string | null;
    user_site_url: string | null;
    user_api_key: string | null;
  }>(`
    SELECT 
      a.id,
      a.external_ref,
      a.stripe_customer_id,
      a.stripe_subscription_id,
      a.plan_key,
      a.plan_interval,
      a.subscription_status,
      a.credits_balance,
      coalesce((SELECT sum(l.remaining_credits) FROM credit_funding_lots l WHERE l.account_id = a.id AND l.status = 'active' AND (l.expires_at IS NULL OR l.expires_at > now())), 0) as purchased_credits,
      a.current_period_end,
      a.created_at,
      a.updated_at,
      (SELECT count(*) FROM credit_funding_lots l WHERE l.account_id = a.id AND l.status = 'active') as active_lots,
      u.email as user_email,
      u.name as user_name,
      u.company_name as user_company,
      u.wordpress_site_url as user_site_url,
      u.api_key as user_api_key
    FROM billing_accounts a
    LEFT JOIN app_users u ON ('v1:user:' || u.id::text) = a.external_ref
    ORDER BY a.updated_at DESC
  `);

  return result.rows.map((row) => ({
    id: row.id,
    externalRef: row.external_ref,
    stripeCustomerId: row.stripe_customer_id,
    stripeSubscriptionId: row.stripe_subscription_id,
    planKey: row.plan_key,
    planInterval: row.plan_interval,
    subscriptionStatus: row.subscription_status,
    creditsBalance: ((BigInt(row.credits_balance) + BigInt(row.purchased_credits || "0")) / 1000000n).toString(),
    currentPeriodEnd: toIsoOrNull(row.current_period_end),
    activeLotsCount: parseInt(row.active_lots, 10),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    userEmail: row.user_email,
    userName: row.user_name,
    companyName: row.user_company,
    wordpressSiteUrl: row.user_site_url,
    apiKey: row.user_api_key,
  }));
}

export async function fetchAdminCustomerDetail(accountId: string) {
  const db = await getAdminDatabase();

  const [accountRes, lotsRes, ledgerRes, ordersRes] = await Promise.all([
    db.query(`
      SELECT a.*, u.email as user_email, u.name as user_name, u.company_name as user_company, u.wordpress_site_url as user_site_url, u.api_key as user_api_key
      FROM billing_accounts a
      LEFT JOIN app_users u ON ('v1:user:' || u.id::text) = a.external_ref
      WHERE a.id = $1
    `, [accountId]),
    db.query(`SELECT * FROM credit_funding_lots WHERE account_id = $1 ORDER BY created_at DESC`, [accountId]),
    db.query(`SELECT * FROM credit_ledger WHERE account_id = $1 ORDER BY id DESC LIMIT 20`, [accountId]),
    db.query(`SELECT * FROM credit_pack_orders WHERE account_id = $1 ORDER BY created_at DESC LIMIT 10`, [accountId]),
  ]);

  if (accountRes.rows.length === 0) {
    return null;
  }

  const account = accountRes.rows[0];
  const now = new Date();
  const activePurchasedAtoms = lotsRes.rows.reduce((sum, l) => {
    if (l.status === "active" && (!l.expires_at || new Date(l.expires_at) > now)) {
      return sum + BigInt(l.remaining_credits);
    }
    return sum;
  }, 0n);

  return {
    account: {
      ...account,
      credits_balance: ((BigInt(account.credits_balance) + activePurchasedAtoms) / 1000000n).toString(),
    },
    lots: lotsRes.rows.map((l) => ({
      ...l,
      original_credits: (BigInt(l.original_credits) / 1000000n).toString(),
      remaining_credits: (BigInt(l.remaining_credits) / 1000000n).toString(),
    })),
    ledger: ledgerRes.rows.map((r) => ({
      ...r,
      delta: (BigInt(r.delta) / 1000000n).toString(),
      balance_after: (BigInt(r.balance_after) / 1000000n).toString(),
    })),
    orders: ordersRes.rows.map((o) => ({
      ...o,
      pack_credits: (BigInt(o.pack_credits) / 1000000n).toString(),
      price_usd: (o.price_amount / 100).toFixed(2),
    })),
  };
}

export async function adjustCustomerCredits(
  accountId: string,
  deltaCredits: number,
  reason: string
): Promise<{ success: boolean; newBalance: string; message: string }> {
  const db = await getAdminDatabase();
  const deltaAtoms = BigInt(Math.round(deltaCredits)) * 1000000n;

  return db.transaction(async (tx) => {
    // 1. Lock account
    const lockedRes = await tx.query<{ credits_balance: string; grant_epoch: string }>(
      "SELECT credits_balance, grant_epoch FROM billing_accounts WHERE id = $1 FOR UPDATE",
      [accountId]
    );

    if (lockedRes.rows.length === 0) {
      throw new Error("Customer account not found.");
    }

    const currentAtoms = BigInt(lockedRes.rows[0].credits_balance);
    const grantEpoch = BigInt(lockedRes.rows[0].grant_epoch);
    const newAtoms = currentAtoms + deltaAtoms;

    if (newAtoms < 0n) {
      throw new Error(`Cannot deduct ${Math.abs(deltaCredits)} credits; current balance is only ${(currentAtoms / 1000000n).toString()} credits.`);
    }

    // 2. Update account balance
    await tx.query(
      "UPDATE billing_accounts SET credits_balance = $1, updated_at = now() WHERE id = $2",
      [newAtoms.toString(), accountId]
    );

    // 3. Insert audit entry in credit_ledger
    const auditReason = `admin_adjustment:${reason.trim() || "manual_adjustment"}`;
    await tx.query(
      "INSERT INTO credit_ledger (account_id, delta, balance_after, reason, grant_epoch) VALUES ($1, $2, $3, $4, $5)",
      [accountId, deltaAtoms.toString(), newAtoms.toString(), auditReason, grantEpoch.toString()]
    );

    const newCredits = (newAtoms / 1000000n).toString();
    return {
      success: true,
      newBalance: newCredits,
      message: `Successfully adjusted credits by ${deltaCredits > 0 ? "+" : ""}${deltaCredits}. New balance: ${newCredits} credits.`,
    };
  });
}

export async function fetchAdminActivity(): Promise<AdminActivityItem[]> {
  const db = await getAdminDatabase();

  const [ledgerRes, ordersRes, webhooksRes] = await Promise.all([
    db.query<{
      id: string;
      delta: string;
      balance_after: string;
      reason: string;
      created_at: Date;
      external_ref: string;
    }>(`
      SELECT l.id, l.delta, l.balance_after, l.reason, l.created_at, a.external_ref
      FROM credit_ledger l
      JOIN billing_accounts a ON l.account_id = a.id
      ORDER BY l.id DESC LIMIT 100
    `),
    db.query<{
      id: string;
      pack_key: string;
      pack_credits: string;
      price_amount: number;
      created_at: Date;
      external_ref: string;
    }>(`
      SELECT o.id, o.pack_key, o.pack_credits, o.price_amount, o.created_at, a.external_ref
      FROM credit_pack_orders o
      JOIN billing_accounts a ON o.account_id = a.id
      WHERE o.payment_status = 'paid'
      ORDER BY o.created_at DESC LIMIT 100
    `),
    db.query<{
      id: string;
      event_type: string;
      outcome: string;
      received_at: Date;
    }>(`
      SELECT id, event_type, outcome, received_at
      FROM stripe_webhook_events
      ORDER BY received_at DESC LIMIT 100
    `),
  ]);

  const items: AdminActivityItem[] = [];

  for (const row of ledgerRes.rows) {
    const delta = (BigInt(row.delta) / 1000000n).toString();
    const isPositive = !delta.startsWith("-");
    items.push({
      id: `ledger-${row.id}`,
      type: "credit_ledger",
      title: `${isPositive ? "+" : ""}${delta} Credits (${row.external_ref})`,
      description: row.reason,
      timestamp: toIso(row.created_at),
      badge: isPositive ? "Credit Grant" : "Credit Debit",
      badgeType: isPositive ? "success" : "warning",
    });
  }

  for (const row of ordersRes.rows) {
    const credits = (BigInt(row.pack_credits) / 1000000n).toString();
    items.push({
      id: `order-${row.id}`,
      type: "pack_order",
      title: `Pack Purchase: ${row.pack_key} ($${(row.price_amount / 100).toFixed(2)})`,
      description: `Customer ${row.external_ref} bought ${credits} credits`,
      timestamp: toIso(row.created_at),
      badge: "Top-up Paid",
      badgeType: "success",
    });
  }

  for (const row of webhooksRes.rows) {
    items.push({
      id: `webhook-${row.id}`,
      type: "webhook",
      title: `Stripe Event: ${row.event_type}`,
      description: `Outcome: ${row.outcome} | Event ID: ${row.id}`,
      timestamp: toIso(row.received_at),
      badge: row.outcome === "handled" ? "Processed" : row.outcome,
      badgeType: row.outcome === "handled" ? "success" : "neutral",
    });
  }

  // Sort descending by timestamp
  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return items.slice(0, 25);
}
