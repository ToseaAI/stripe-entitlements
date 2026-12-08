import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { getAuthDb } from "@/lib/auth-service";
import { getBillingRuntime } from "@/lib/billing-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate user
    let token: string | null = null;
    const authHeader = request.headers.get("authorization");
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      token = authHeader.slice(7).trim();
    }
    if (!token) {
      const cookieHeader = request.headers.get("cookie");
      if (cookieHeader) {
        const match = cookieHeader.match(/wn_session=([a-zA-Z0-9_-]+)/);
        if (match) token = match[1];
      }
    }

    if (!token) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const db = await getAuthDb();
    const sessionRes = await db.query<{ id: string; email: string }>(
      `SELECT u.id, u.email 
       FROM app_sessions s 
       JOIN app_users u ON s.user_id = u.id 
       WHERE s.token = $1 AND s.expires_at > now()`,
      [token]
    );

    if (sessionRes.rows.length === 0) {
      return NextResponse.json({ ok: false, error: "Session invalid or expired" }, { status: 401 });
    }

    const user = sessionRes.rows[0];
    const externalRef = `v1:user:${user.id}`;

    // 2. Find billing account
    const accRes = await db.query<{ id: string }>(
      `SELECT id FROM billing_accounts WHERE external_ref = $1`,
      [externalRef]
    );

    if (accRes.rows.length === 0) {
      return NextResponse.json({ ok: false, error: "Billing account not found" }, { status: 404 });
    }

    const accountId = accRes.rows[0].id;

    // 3. Find pending/scheduled plan change
    const changeRes = await db.query<{ id: string; stripe_schedule_id: string | null; status: string }>(
      `SELECT id, stripe_schedule_id, status 
       FROM billing_plan_changes 
       WHERE account_id = $1::uuid 
         AND status IN ('scheduled', 'reserved', 'previewed', 'applying', 'requires_action')
       ORDER BY created_at DESC LIMIT 1`,
      [accountId]
    );

    if (changeRes.rows.length === 0) {
      return NextResponse.json({ ok: false, error: "No pending or scheduled plan change found" }, { status: 400 });
    }

    const pendingChange = changeRes.rows[0];

    // 4. If a Stripe subscription schedule exists, release it
    if (pendingChange.stripe_schedule_id) {
      const runtime = await getBillingRuntime();
      const secretKey = runtime.kernel.settings.stripeSecretKey;
      if (secretKey) {
        const stripe = new Stripe(secretKey, {
          apiVersion: "2025-01-27.acacia" as any,
        });
        try {
          await stripe.subscriptionSchedules.release(pendingChange.stripe_schedule_id);
        } catch (stripeErr: any) {
          console.warn("Stripe subscription schedule release notice:", stripeErr?.message || stripeErr);
        }
      }
    }

    // 5. Update database record to failed/canceled
    await db.query(
      `UPDATE billing_plan_changes 
       SET status = 'failed', last_error = 'canceled_by_user', updated_at = now() 
       WHERE id = $1::uuid`,
      [pendingChange.id]
    );

    return NextResponse.json({
      ok: true,
      message: "Scheduled plan change canceled successfully. Your current plan remains active and you may now change plans immediately.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to cancel plan change";
    console.error("Cancel plan change error:", err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
