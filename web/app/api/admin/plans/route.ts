import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import {
  PLAN_LIMITS,
  normalizePlanFeatures,
  normalizePlanLimits,
} from "@tosea/stripe-entitlements";
import { authenticateAdminRequest, getEffectiveStripeCredentials, getAuthDb } from "@/lib/auth-service";
import { resetBillingRuntime } from "@/lib/billing-server";
import { listDbPlans, listDbCreditPacks } from "@/lib/catalog-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface PlanInput {
  key: string;
  name: string;
  description: string;
  currency?: string;
  rank: number;
  monthly_credits: number;
  month_usd: number;
  year_usd: number;
  features?: string[];
  limits?: Record<string, unknown>;
}

function validateAndNormalizeLimits(
  rawLimits: unknown,
  fallbackLimits?: Readonly<Record<string, unknown>>,
): { ok: true; limits: Record<string, number> } | { ok: false; error: string } {
  const source =
    rawLimits !== null && typeof rawLimits === "object" && !Array.isArray(rawLimits)
      ? (rawLimits as Record<string, unknown>)
      : {};
  for (const def of PLAN_LIMITS) {
    const rawVal = source[def.key];
    if (rawVal !== undefined && rawVal !== null && rawVal !== "") {
      const parsed = Number(rawVal);
      if (!Number.isInteger(parsed) || parsed < def.min) {
        return {
          ok: false,
          error: `${def.label} must be an integer >= ${def.min}.`,
        };
      }
    }
  }
  return {
    ok: true,
    limits: normalizePlanLimits(source, fallbackLimits),
  };
}

function buildStripeProductMetadata(
  key: string,
  features: string[],
  limits: Record<string, number>,
): Record<string, string> {
  return {
    product_line: process.env.PRODUCT_LINE || "stripe_entitlements",
    plan_key: key,
    features: features.join(","),
    ...Object.fromEntries(
      Object.entries(limits).map(([k, v]) => [`limit_${k}`, String(v)]),
    ),
  };
}

export async function GET(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }

  try {
    const [plans, packRows] = await Promise.all([listDbPlans(), listDbCreditPacks()]);
    const prefix = process.env.STRIPE_PRICE_LOOKUP_PREFIX || "ent";
    const creditPacks = packRows.map((pack) => ({
      ...pack,
      lookup_key: `${prefix}_pack_${pack.key}`,
    }));

    return NextResponse.json({ plans, creditPacks });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load catalog";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }

  try {
    const body: PlanInput = await request.json();
    const key = body.key?.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (!key || key.length < 2 || key.length > 32 || !/^[a-z]/.test(key)) {
      return NextResponse.json(
        { error: "Plan key must be 2–32 lowercase alphanumeric characters starting with a letter." },
        { status: 400 },
      );
    }

    const name = body.name?.trim();
    if (!name || name.length > 100) {
      return NextResponse.json({ error: "Plan name must be between 1 and 100 characters." }, { status: 400 });
    }

    const description = body.description?.trim() || "";
    if (description.length > 500) {
      return NextResponse.json({ error: "Description must be at most 500 characters." }, { status: 400 });
    }

    const rank = Number(body.rank);
    if (!Number.isInteger(rank) || rank <= 0) {
      return NextResponse.json({ error: "Rank must be a positive integer." }, { status: 400 });
    }

    const monthly_credits = Number(body.monthly_credits);
    if (!Number.isInteger(monthly_credits) || monthly_credits <= 0) {
      return NextResponse.json({ error: "Monthly credits must be a positive integer." }, { status: 400 });
    }

    const month_usd = Number(body.month_usd);
    if (!Number.isInteger(month_usd) || month_usd <= 0) {
      return NextResponse.json({ error: "Monthly price must be a positive integer in USD." }, { status: 400 });
    }

    const year_usd = Number(body.year_usd);
    if (!Number.isInteger(year_usd) || year_usd <= 0) {
      return NextResponse.json({ error: "Yearly price must be a positive integer in USD." }, { status: 400 });
    }

    const features = normalizePlanFeatures(body.features);
    const limitResult = validateAndNormalizeLimits(body.limits);
    if (!limitResult.ok) {
      return NextResponse.json({ error: limitResult.error }, { status: 400 });
    }
    const limits = limitResult.limits;

    const existingPlans = await listDbPlans();
    if (existingPlans.some((p) => p.key === key)) {
      return NextResponse.json({ error: `A plan with key '${key}' already exists.` }, { status: 400 });
    }
    if (existingPlans.some((p) => Number(p.rank) === rank)) {
      return NextResponse.json({ error: `A plan with rank ${rank} already exists. Choose a unique rank.` }, { status: 400 });
    }

    const prefix = process.env.STRIPE_PRICE_LOOKUP_PREFIX || "ent";
    let stripeSyncMessage = "Stripe not connected; plan saved to database.";
    const creds = await getEffectiveStripeCredentials();
    if (creds.secretKey) {
      const stripe = new Stripe(creds.secretKey, {
        apiVersion: "2025-01-27.acacia" as any,
      });

      try {
        const product = await stripe.products.create({
          name,
          description: description || undefined,
          metadata: buildStripeProductMetadata(key, features, limits),
        });

        const monthLookupKey = `${prefix}_${key}_month`;
        await stripe.prices.create({
          product: product.id,
          currency: "usd",
          unit_amount: month_usd * 100,
          recurring: { interval: "month" },
          lookup_key: monthLookupKey,
          transfer_lookup_key: true,
          metadata: { plan_key: key, interval: "month" },
        });

        const yearLookupKey = `${prefix}_${key}_year`;
        await stripe.prices.create({
          product: product.id,
          currency: "usd",
          unit_amount: year_usd * 100,
          recurring: { interval: "year" },
          lookup_key: yearLookupKey,
          transfer_lookup_key: true,
          metadata: { plan_key: key, interval: "year" },
        });

        stripeSyncMessage = `Successfully created in Stripe: Product '${name}', Prices: ${monthLookupKey} ($${month_usd}/mo) and ${yearLookupKey} ($${year_usd}/yr).`;
      } catch (stripeErr: any) {
        return NextResponse.json(
          { error: `Stripe product/price creation failed: ${stripeErr?.message || stripeErr}` },
          { status: 400 },
        );
      }
    }

    const db = await getAuthDb();
    await db.query(
      `INSERT INTO catalog_plans (key, name, description, currency, rank, monthly_credits, month_usd, year_usd, features, limits)
       VALUES ($1, $2, $3, 'usd', $4, $5, $6, $7, $8::jsonb, $9::jsonb)`,
      [
        key,
        name,
        description,
        rank,
        monthly_credits,
        month_usd,
        year_usd,
        JSON.stringify(features),
        JSON.stringify(limits),
      ],
    );
    resetBillingRuntime();

    return NextResponse.json({
      ok: true,
      message: `Plan '${name}' created successfully! ${stripeSyncMessage}`,
      plan: {
        key,
        name,
        description,
        rank,
        monthly_credits,
        month_usd,
        year_usd,
        features,
        limits,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create plan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }

  try {
    const body: PlanInput = await request.json();
    const key = body.key?.trim().toLowerCase();
    if (!key) {
      return NextResponse.json({ error: "Plan key is required." }, { status: 400 });
    }

    const existingPlans = await listDbPlans();
    const existingPlan = existingPlans.find((p) => p.key === key);
    if (!existingPlan) {
      return NextResponse.json({ error: `Plan '${key}' does not exist.` }, { status: 404 });
    }

    const name = body.name?.trim();
    if (!name || name.length > 100) {
      return NextResponse.json({ error: "Plan name must be between 1 and 100 characters." }, { status: 400 });
    }

    const description = body.description?.trim() || "";
    if (description.length > 500) {
      return NextResponse.json({ error: "Description must be at most 500 characters." }, { status: 400 });
    }

    const rank = Number(body.rank);
    if (!Number.isInteger(rank) || rank <= 0) {
      return NextResponse.json({ error: "Rank must be a positive integer." }, { status: 400 });
    }

    const monthly_credits = Number(body.monthly_credits);
    if (!Number.isInteger(monthly_credits) || monthly_credits <= 0) {
      return NextResponse.json({ error: "Monthly credits must be a positive integer." }, { status: 400 });
    }

    const month_usd = Number(body.month_usd);
    if (!Number.isInteger(month_usd) || month_usd <= 0) {
      return NextResponse.json({ error: "Monthly price must be a positive integer in USD." }, { status: 400 });
    }

    const year_usd = Number(body.year_usd);
    if (!Number.isInteger(year_usd) || year_usd <= 0) {
      return NextResponse.json({ error: "Yearly price must be a positive integer in USD." }, { status: 400 });
    }

    const features = Array.isArray(body.features)
      ? normalizePlanFeatures(body.features)
      : normalizePlanFeatures(existingPlan.features);

    const limitResult = validateAndNormalizeLimits(
      body.limits,
      existingPlan.limits as Record<string, unknown>,
    );
    if (!limitResult.ok) {
      return NextResponse.json({ error: limitResult.error }, { status: 400 });
    }
    const limits = limitResult.limits;

    const prefix = process.env.STRIPE_PRICE_LOOKUP_PREFIX || "ent";
    let stripeUpdateMessage = "";
    const stripeCreds = await getEffectiveStripeCredentials();
    if (stripeCreds.secretKey) {
      try {
        const stripe = new Stripe(stripeCreds.secretKey, {
          apiVersion: (process.env.STRIPE_API_VERSION as any) || "2026-06-24.dahlia",
        });

        const productSearch = await stripe.products.search({ query: `metadata['plan_key']:'${key}'` }).catch(() => ({ data: [] }));
        const product = productSearch.data[0];
        if (product) {
          await stripe.products.update(product.id, {
            name,
            description: description || undefined,
            metadata: buildStripeProductMetadata(key, features, limits),
          });
        }

        if (product && Number(existingPlan.month_usd) !== month_usd) {
          await stripe.prices.create({
            product: product.id,
            currency: "usd",
            unit_amount: month_usd * 100,
            recurring: { interval: "month" },
            lookup_key: `${prefix}_${key}_month`,
            transfer_lookup_key: true,
            metadata: { plan_key: key, interval: "month" },
          });
        }

        if (product && Number(existingPlan.year_usd) !== year_usd) {
          await stripe.prices.create({
            product: product.id,
            currency: "usd",
            unit_amount: year_usd * 100,
            recurring: { interval: "year" },
            lookup_key: `${prefix}_${key}_year`,
            transfer_lookup_key: true,
            metadata: { plan_key: key, interval: "year" },
          });
        }

        stripeUpdateMessage = "Stripe catalog updated.";
      } catch (stripeErr: any) {
        console.warn("Stripe update notice:", stripeErr?.message);
        stripeUpdateMessage = `(Stripe notice: ${stripeErr?.message || "Updated database only"})`;
      }
    }

    const db = await getAuthDb();
    await db.query(
      `UPDATE catalog_plans
       SET name = $2, description = $3, rank = $4, monthly_credits = $5,
           month_usd = $6, year_usd = $7, features = $8::jsonb, limits = $9::jsonb, updated_at = now()
       WHERE key = $1`,
      [
        key,
        name,
        description,
        rank,
        monthly_credits,
        month_usd,
        year_usd,
        JSON.stringify(features),
        JSON.stringify(limits),
      ],
    );
    resetBillingRuntime();

    return NextResponse.json({
      ok: true,
      message: `Plan '${name}' updated successfully! ${stripeUpdateMessage}`,
      plan: {
        key,
        name,
        description,
        rank,
        monthly_credits,
        month_usd,
        year_usd,
        features,
        limits,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update plan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key")?.trim().toLowerCase();
    if (!key) {
      return NextResponse.json({ error: "Plan key is required." }, { status: 400 });
    }

    const existingPlans = await listDbPlans();
    const targetPlan = existingPlans.find((p) => p.key === key);
    if (!targetPlan) {
      return NextResponse.json({ error: `Plan '${key}' not found.` }, { status: 404 });
    }
    if (existingPlans.length <= 1) {
      return NextResponse.json({ error: "At least one pricing plan must remain in the catalog." }, { status: 400 });
    }

    const db = await getAuthDb();
    const activeSubsRes = await db.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM billing_accounts WHERE plan_key = $1 AND subscription_status = 'active'`,
      [key],
    );
    const activeCount = parseInt(activeSubsRes.rows[0]?.count || "0", 10);
    if (activeCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete plan '${key}' because ${activeCount} customer(s) currently have an active subscription on it.` },
        { status: 400 },
      );
    }

    let stripeArchiveMessage = "";
    const stripeCreds = await getEffectiveStripeCredentials();
    if (stripeCreds.secretKey) {
      try {
        const stripe = new Stripe(stripeCreds.secretKey, {
          apiVersion: (process.env.STRIPE_API_VERSION as any) || "2026-06-24.dahlia",
        });

        const productSearch = await stripe.products.search({ query: `metadata['plan_key']:'${key}'` }).catch(() => ({ data: [] }));
        for (const prod of productSearch.data) {
          await stripe.products.update(prod.id, { active: false });
        }
        stripeArchiveMessage = "Stripe product archived.";
      } catch (stripeErr: any) {
        console.warn("Stripe archive notice:", stripeErr?.message);
      }
    }

    await db.query(`DELETE FROM catalog_plans WHERE key = $1`, [key]);
    resetBillingRuntime();

    return NextResponse.json({
      ok: true,
      message: `Plan '${targetPlan.name}' deleted successfully. ${stripeArchiveMessage}`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete plan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
