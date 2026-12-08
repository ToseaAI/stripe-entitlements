import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { authenticateAdminRequest, getEffectiveStripeCredentials, getAuthDb } from "@/lib/auth-service";
import { resetBillingRuntime } from "@/lib/billing-server";
import { listDbCreditPacks } from "@/lib/catalog-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CreditPackInput {
  key: string;
  name: string;
  description: string;
  credits: number;
  price_usd: number;
  rank: number;
  expires_days?: number;
}

export async function GET(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }

  try {
    const rows = await listDbCreditPacks();
    const prefix = process.env.STRIPE_PRICE_LOOKUP_PREFIX || "ent";
    const creditPacks = rows.map((pack) => ({
      ...pack,
      lookup_key: `${prefix}_pack_${pack.key}`,
    }));
    return NextResponse.json({ creditPacks });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load credit packs";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }

  try {
    const body: CreditPackInput = await request.json();
    const key = body.key?.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (!key || key.length < 2 || key.length > 32 || !/^[a-z]/.test(key)) {
      return NextResponse.json(
        { error: "Pack key must be 2–32 lowercase alphanumeric characters starting with a letter." },
        { status: 400 },
      );
    }

    const name = body.name?.trim();
    if (!name || name.length > 100) {
      return NextResponse.json({ error: "Pack name must be between 1 and 100 characters." }, { status: 400 });
    }

    const description = body.description?.trim() || "";
    const credits = Number(body.credits);
    if (!Number.isInteger(credits) || credits <= 0) {
      return NextResponse.json({ error: "Credits must be a positive integer." }, { status: 400 });
    }

    const price_usd = Number(body.price_usd);
    if (!Number.isInteger(price_usd) || price_usd <= 0) {
      return NextResponse.json({ error: "Price must be a positive integer in USD." }, { status: 400 });
    }

    const rank = Number(body.rank) || 10;
    const expires_days = Number(body.expires_days) || 365;

    const existingPacks = await listDbCreditPacks();
    if (existingPacks.some((p) => p.key === key)) {
      return NextResponse.json({ error: `A credit pack with key '${key}' already exists.` }, { status: 400 });
    }

    const prefix = process.env.STRIPE_PRICE_LOOKUP_PREFIX || "ent";
    let stripeSyncMessage = "Stripe not connected; pack saved to database.";
    const creds = await getEffectiveStripeCredentials();
    if (creds.secretKey) {
      try {
        const stripe = new Stripe(creds.secretKey, {
          apiVersion: (process.env.STRIPE_API_VERSION as any) || "2025-01-27.acacia",
        });

        const product = await stripe.products.create({
          name: `WooNinjas ${name}`,
          description: description || `One-time credit pack: ${credits} credits`,
          metadata: {
            product_line: process.env.PRODUCT_LINE || "stripe_entitlements",
            credit_pack: key,
          },
        });

        const lookupKey = `${prefix}_pack_${key}`;
        await stripe.prices.create({
          product: product.id,
          currency: "usd",
          unit_amount: price_usd * 100,
          lookup_key: lookupKey,
          transfer_lookup_key: true,
          metadata: {
            credit_pack: key,
          },
        });

        stripeSyncMessage = `Successfully created in Stripe: Product '${name}' and Price ${lookupKey} ($${price_usd}).`;
      } catch (stripeErr: any) {
        return NextResponse.json(
          { error: `Stripe product/price creation failed: ${stripeErr?.message || stripeErr}` },
          { status: 400 },
        );
      }
    }

    const db = await getAuthDb();
    await db.query(
      `INSERT INTO catalog_credit_packs (key, name, description, currency, rank, credits, price_usd, expires_days)
       VALUES ($1, $2, $3, 'usd', $4, $5, $6, $7)`,
      [key, name, description, rank, credits, price_usd, expires_days],
    );
    resetBillingRuntime();

    return NextResponse.json({
      ok: true,
      message: `Credit Pack '${name}' created successfully! ${stripeSyncMessage}`,
      pack: {
        key,
        name,
        description,
        credits,
        price_usd,
        rank,
        expires_days,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create credit pack";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }

  try {
    const body: CreditPackInput = await request.json();
    const key = body.key?.trim().toLowerCase();
    if (!key) {
      return NextResponse.json({ error: "Pack key is required." }, { status: 400 });
    }

    const existingPacks = await listDbCreditPacks();
    const existingPack = existingPacks.find((p) => p.key === key);
    if (!existingPack) {
      return NextResponse.json({ error: `Credit pack '${key}' does not exist.` }, { status: 404 });
    }

    const name = body.name?.trim();
    if (!name || name.length > 100) {
      return NextResponse.json({ error: "Pack name must be between 1 and 100 characters." }, { status: 400 });
    }

    const description = body.description?.trim() || "";
    const credits = Number(body.credits);
    if (!Number.isInteger(credits) || credits <= 0) {
      return NextResponse.json({ error: "Credits must be a positive integer." }, { status: 400 });
    }

    const price_usd = Number(body.price_usd);
    if (!Number.isInteger(price_usd) || price_usd <= 0) {
      return NextResponse.json({ error: "Price must be a positive integer in USD." }, { status: 400 });
    }

    const rank = Number(body.rank) || Number(existingPack.rank) || 10;
    const expires_days = Number(body.expires_days) || Number(existingPack.expires_days) || 365;

    const prefix = process.env.STRIPE_PRICE_LOOKUP_PREFIX || "ent";
    let stripeUpdateMessage = "";
    const creds = await getEffectiveStripeCredentials();
    if (creds.secretKey) {
      try {
        const stripe = new Stripe(creds.secretKey, {
          apiVersion: (process.env.STRIPE_API_VERSION as any) || "2025-01-27.acacia",
        });

        const productSearch = await stripe.products.search({ query: `metadata['credit_pack']:'${key}'` }).catch(() => ({ data: [] }));
        const product = productSearch.data[0];
        if (product) {
          await stripe.products.update(product.id, {
            name: `WooNinjas ${name}`,
            description: description || `One-time credit pack: ${credits} credits`,
          });
        }

        if (product && Number(existingPack.price_usd) !== price_usd) {
          await stripe.prices.create({
            product: product.id,
            currency: "usd",
            unit_amount: price_usd * 100,
            lookup_key: `${prefix}_pack_${key}`,
            transfer_lookup_key: true,
            metadata: { credit_pack: key },
          });
        }
        stripeUpdateMessage = "Stripe pack updated.";
      } catch (stripeErr: any) {
        console.warn("Stripe pack update notice:", stripeErr?.message);
      }
    }

    const db = await getAuthDb();
    await db.query(
      `UPDATE catalog_credit_packs
       SET name = $2, description = $3, rank = $4, credits = $5, price_usd = $6, expires_days = $7, updated_at = now()
       WHERE key = $1`,
      [key, name, description, rank, credits, price_usd, expires_days],
    );
    resetBillingRuntime();

    return NextResponse.json({
      ok: true,
      message: `Credit Pack '${name}' updated successfully! ${stripeUpdateMessage}`,
      pack: { key, name, description, credits, price_usd, rank, expires_days },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update credit pack";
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
      return NextResponse.json({ error: "Pack key is required." }, { status: 400 });
    }

    const existingPacks = await listDbCreditPacks();
    const targetPack = existingPacks.find((p) => p.key === key);
    if (!targetPack) {
      return NextResponse.json({ error: `Credit pack '${key}' not found.` }, { status: 404 });
    }

    const stripeCreds = await getEffectiveStripeCredentials();
    if (stripeCreds.secretKey) {
      try {
        const stripe = new Stripe(stripeCreds.secretKey, {
          apiVersion: (process.env.STRIPE_API_VERSION as any) || "2025-01-27.acacia",
        });

        const productSearch = await stripe.products.search({ query: `metadata['credit_pack']:'${key}'` }).catch(() => ({ data: [] }));
        for (const prod of productSearch.data) {
          await stripe.products.update(prod.id, { active: false });
        }
      } catch (stripeErr: any) {
        console.warn("Stripe archive notice:", stripeErr?.message);
      }
    }

    const db = await getAuthDb();
    await db.query(`DELETE FROM catalog_credit_packs WHERE key = $1`, [key]);
    resetBillingRuntime();

    return NextResponse.json({
      ok: true,
      message: `Credit Pack '${targetPack.name}' deleted successfully.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete credit pack";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
