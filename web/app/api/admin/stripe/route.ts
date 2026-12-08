import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { authenticateAdminRequest, getEffectiveStripeCredentials, setAppSetting } from "@/lib/auth-service";
import { resetBillingRuntime } from "@/lib/billing-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function maskSecret(val: string, prefixLen = 7, suffixLen = 4): string {
  if (!val) return "Not Configured";
  if (val.length <= prefixLen + suffixLen) return "••••••••";
  const prefix = val.slice(0, prefixLen);
  const suffix = val.slice(-suffixLen);
  return `${prefix}••••••••${suffix}`;
}

export async function GET(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }
  try {
    const creds = await getEffectiveStripeCredentials();
    const webhookUrl = `${request.nextUrl.origin}/webhooks/stripe`;

    if (!creds.secretKey) {
      return NextResponse.json({
        connected: false,
        mode: "unknown",
        accountId: null,
        currency: "usd",
        availableBalance: 0,
        publishableKeyMasked: maskSecret(creds.publishableKey, 7, 4),
        secretKeyMasked: "Not Configured",
        webhookSecretMasked: "Not Configured",
        webhookUrl,
      });
    }

    const stripe = new Stripe(creds.secretKey, {
      apiVersion: "2025-01-27.acacia" as any,
    });

    let livemode = creds.secretKey.startsWith("sk_live_");
    let accountId = "Unknown";
    let currency = "usd";
    let availableBalance = 0;

    try {
      const balance = await stripe.balance.retrieve();
      livemode = balance.livemode;
      if (balance.available && balance.available.length > 0) {
        availableBalance = balance.available[0].amount / 100;
        currency = balance.available[0].currency;
      }
      try {
        const acc = await (stripe.accounts as any).retrieve();
        accountId = acc.id;
      } catch {
        // Fallback for standard restricted keys
        accountId = "Standard Account";
      }
    } catch (apiErr: any) {
      return NextResponse.json({
        connected: false,
        error: apiErr.message || "Failed to connect to Stripe with configured keys",
        mode: livemode ? "live" : "test",
        accountId: null,
        currency: "usd",
        availableBalance: 0,
        publishableKeyMasked: maskSecret(creds.publishableKey, 7, 4),
        secretKeyMasked: maskSecret(creds.secretKey, 7, 4),
        webhookSecretMasked: maskSecret(creds.webhookSecret, 6, 4),
        webhookUrl,
      });
    }

    return NextResponse.json({
      connected: true,
      mode: livemode ? "live" : "test",
      accountId,
      currency: currency.toUpperCase(),
      availableBalance,
      publishableKeyMasked: maskSecret(creds.publishableKey, 7, 4),
      secretKeyMasked: maskSecret(creds.secretKey, 7, 4),
      webhookSecretMasked: maskSecret(creds.webhookSecret, 6, 4),
      webhookUrl,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load Stripe settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ ok: false, error: "Access denied. Administrator privileges required." }, { status: 403 });
  }
  try {
    const body = await request.json().catch(() => ({}));
    const { secretKey, publishableKey, webhookSecret } = body;

    if (!secretKey) {
      return NextResponse.json({ ok: false, error: "Stripe Secret Key is required" }, { status: 400 });
    }

    // 1. Verify key with Stripe API
    const testStripe = new Stripe(secretKey, {
      apiVersion: "2025-01-27.acacia" as any,
    });

    try {
      await testStripe.balance.retrieve();
    } catch (testErr: any) {
      return NextResponse.json({
        ok: false,
        error: `Stripe verification failed: ${testErr.message || "Invalid Secret Key"}`,
      }, { status: 400 });
    }

    // 2. Persist in database app_settings
    await setAppSetting("stripe_secret_key", secretKey.trim());
    if (publishableKey) {
      await setAppSetting("stripe_publishable_key", publishableKey.trim());
    }
    if (webhookSecret) {
      await setAppSetting("stripe_webhook_secret", webhookSecret.trim());
    }

    // 3. Reset in-memory runtime so all subsequent requests use the new configuration
    resetBillingRuntime();

    return NextResponse.json({
      ok: true,
      message: "Stripe credentials verified and updated successfully!",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update Stripe configuration";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
