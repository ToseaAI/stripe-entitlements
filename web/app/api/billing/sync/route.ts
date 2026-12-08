import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import Stripe from "stripe";
import { getBillingRuntime } from "@/lib/billing-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { checkout_session_id } = body;

    const runtime = await getBillingRuntime();
    const secretKey = runtime.kernel.settings.stripeSecretKey;
    const webhookSecret = runtime.kernel.settings.stripeWebhookSecret;

    if (!secretKey || !webhookSecret) {
      return NextResponse.json({ ok: false, error: "Stripe not configured" }, { status: 500 });
    }

    const stripe = new Stripe(secretKey, {
      apiVersion: "2025-01-27.acacia" as any,
    });

    let targetSession: Stripe.Checkout.Session | null = null;
    if (checkout_session_id) {
      targetSession = await stripe.checkout.sessions.retrieve(checkout_session_id, {
        expand: ["subscription"],
      });
    }

    // List recent events from Stripe
    const eventsList = await stripe.events.list({ limit: 25 });
    let syncedEventsCount = 0;

    for (const event of eventsList.data) {
      let isRelevant = false;

      if (targetSession) {
        if (event.data.object && (event.data.object as any).id === targetSession.id) {
          isRelevant = true;
        }
        if (
          targetSession.subscription &&
          event.data.object &&
          ((event.data.object as any).subscription === (typeof targetSession.subscription === "string" ? targetSession.subscription : targetSession.subscription.id) ||
           (event.data.object as any).id === (typeof targetSession.subscription === "string" ? targetSession.subscription : targetSession.subscription.id))
        ) {
          isRelevant = true;
        }
      }

      if (
        isRelevant &&
        (event.type === "checkout.session.completed" ||
         event.type === "invoice.paid" ||
         event.type === "customer.subscription.created" ||
         event.type === "payment_intent.succeeded")
      ) {
        // Construct signature
        const payloadString = JSON.stringify(event);
        const timestamp = Math.floor(Date.now() / 1000);
        const hmac = crypto
          .createHmac("sha256", webhookSecret)
          .update(`${timestamp}.${payloadString}`)
          .digest("hex");
        const signature = `t=${timestamp},v1=${hmac}`;

        // Forward to runtime webhook handler directly
        const webhookRequest = new Request("http://localhost:3000/webhooks/stripe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Stripe-Signature": signature,
          },
          body: payloadString,
        });

        await runtime.handler(webhookRequest);
        syncedEventsCount++;
      }
    }

    return NextResponse.json({
      ok: true,
      syncedEventsCount,
      message: `Synchronized ${syncedEventsCount} Stripe event(s).`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Sync failed";
    console.error("Billing sync error:", err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
