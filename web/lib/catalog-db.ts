import {
  CreditAmount,
  PlanCatalog,
  type CreditPack,
  type Plan,
  normalizePlanFeatures,
  normalizePlanLimits,
} from "@tosea/stripe-entitlements";
import { ensureAuthTables, getAuthDb } from "@/lib/auth-service";

export interface DbPlanRow {
  key: string;
  name: string;
  description: string;
  currency: string;
  rank: number;
  monthly_credits: number;
  month_usd: number;
  year_usd: number;
  features: unknown;
  limits: unknown;
}

export interface DbCreditPackRow {
  key: string;
  name: string;
  description: string;
  currency: string;
  rank: number;
  credits: number;
  price_usd: number;
  expires_days: number;
}

const DEFAULT_SEED_PLANS: readonly DbPlanRow[] = [
  {
    key: "starter",
    name: "Starter",
    description:
      "Core WordPress health checks, error diagnosis, and log retention for single sites.",
    currency: "usd",
    rank: 10,
    monthly_credits: 300,
    month_usd: 19,
    year_usd: 137,
    features: [],
    limits: {
      connected_sites: 1,
      concurrent_jobs: 1,
      max_pages_per_crawl: 100,
      log_retention_days: 30,
    },
  },
  {
    key: "pro",
    name: "Pro",
    description:
      "Automated safe fixes with restore points, helper plugins, and multi-site WordPress QA.",
    currency: "usd",
    rank: 20,
    monthly_credits: 1000,
    month_usd: 49,
    year_usd: 353,
    features: ["auto_fix", "helper_plugins"],
    limits: {
      connected_sites: 5,
      concurrent_jobs: 3,
      max_pages_per_crawl: 500,
      log_retention_days: 90,
    },
  },
  {
    key: "ultra",
    name: "Agency",
    description: "Priority queue and high-volume agency QA limits.",
    currency: "usd",
    rank: 30,
    monthly_credits: 4000,
    month_usd: 149,
    year_usd: 1073,
    features: ["auto_fix", "helper_plugins", "priority_queue"],
    limits: {
      connected_sites: 25,
      concurrent_jobs: 10,
      max_pages_per_crawl: 2000,
      log_retention_days: 365,
    },
  },
];

const DEFAULT_SEED_PACKS: readonly DbCreditPackRow[] = [
  {
    key: "boost-100",
    name: "Boost 100",
    description: "A small one-time balance for occasional extra jobs.",
    currency: "usd",
    rank: 10,
    credits: 100,
    price_usd: 15,
    expires_days: 365,
  },
  {
    key: "boost-500",
    name: "Boost 500",
    description: "A one-time credit balance for bursty product usage.",
    currency: "usd",
    rank: 20,
    credits: 500,
    price_usd: 59,
    expires_days: 365,
  },
  {
    key: "boost-2000",
    name: "Boost 2,000",
    description: "A larger one-time balance for high-volume bursts.",
    currency: "usd",
    rank: 30,
    credits: 2000,
    price_usd: 199,
    expires_days: 365,
  },
];

let seededCatalog = false;

export async function ensureCatalogSeeded(): Promise<void> {
  await ensureAuthTables();
  if (seededCatalog) return;
  const db = await getAuthDb();

  const planCount = await db.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM catalog_plans`,
  );
  if (Number(planCount.rows[0]?.count ?? 0) === 0) {
    for (const p of DEFAULT_SEED_PLANS) {
      await db.query(
        `INSERT INTO catalog_plans (key, name, description, currency, rank, monthly_credits, month_usd, year_usd, features, limits)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
         ON CONFLICT (key) DO NOTHING`,
        [
          p.key,
          p.name,
          p.description,
          p.currency,
          p.rank,
          p.monthly_credits,
          p.month_usd,
          p.year_usd,
          JSON.stringify(p.features),
          JSON.stringify(p.limits),
        ],
      );
    }
  }

  const packCount = await db.query<{ count: string }>(
    `SELECT count(*)::text AS count FROM catalog_credit_packs`,
  );
  if (Number(packCount.rows[0]?.count ?? 0) === 0) {
    for (const pack of DEFAULT_SEED_PACKS) {
      await db.query(
        `INSERT INTO catalog_credit_packs (key, name, description, currency, rank, credits, price_usd, expires_days)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (key) DO NOTHING`,
        [
          pack.key,
          pack.name,
          pack.description,
          pack.currency,
          pack.rank,
          pack.credits,
          pack.price_usd,
          pack.expires_days,
        ],
      );
    }
  }

  seededCatalog = true;
}

export async function listDbPlans(): Promise<DbPlanRow[]> {
  await ensureCatalogSeeded();
  const db = await getAuthDb();
  const res = await db.query<DbPlanRow>(
    `SELECT key, name, description, currency, rank, monthly_credits, month_usd, year_usd, features, limits
     FROM catalog_plans
     ORDER BY rank ASC`,
  );
  return res.rows;
}

export async function listDbCreditPacks(): Promise<DbCreditPackRow[]> {
  await ensureCatalogSeeded();
  const db = await getAuthDb();
  const res = await db.query<DbCreditPackRow>(
    `SELECT key, name, description, currency, rank, credits, price_usd, expires_days
     FROM catalog_credit_packs
     ORDER BY rank ASC`,
  );
  return res.rows;
}

export async function loadPlanCatalogFromDb(
  lookupPrefix = process.env.STRIPE_PRICE_LOOKUP_PREFIX || "ent",
): Promise<PlanCatalog> {
  const [planRows, packRows] = await Promise.all([
    listDbPlans(),
    listDbCreditPacks(),
  ]);

  const plans = new Map<string, Plan>();
  for (const row of planRows) {
    plans.set(row.key, {
      key: row.key,
      name: row.name,
      description: row.description,
      currency: "usd",
      rank: Number(row.rank),
      monthlyCredits: CreditAmount.parse(String(row.monthly_credits), {
        allowZero: false,
      }),
      monthUsd: Number(row.month_usd),
      yearUsd: Number(row.year_usd),
      features: new Set(normalizePlanFeatures(row.features)),
      limits: normalizePlanLimits(row.limits),
    });
  }

  const creditPacks = new Map<string, CreditPack>();
  for (const row of packRows) {
    creditPacks.set(row.key, {
      key: row.key,
      name: row.name,
      description: row.description,
      currency: "usd",
      rank: Number(row.rank),
      credits: CreditAmount.parse(String(row.credits), { allowZero: false }),
      priceUsd: Number(row.price_usd),
      expiresDays: Number(row.expires_days),
    });
  }

  return new PlanCatalog(plans, lookupPrefix, creditPacks);
}
