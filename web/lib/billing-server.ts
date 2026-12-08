import {
  createBillingRuntime,
  type BillingRuntime,
  type AuthAccountAdapter,
  type AuthenticatedIdentity,
  AuthenticationError,
  DemoBearerAuthAdapter,
  FEATURE_LABELS,
  LIMIT_PRESENTATION,
} from "@tosea/stripe-entitlements";
import { ensureAuthTables, getAuthDb, getEffectiveStripeCredentials } from "./auth-service";
import { loadPlanCatalogFromDb } from "./catalog-db";
import { getFreeTierConfig } from "./free-tier";

let sharedRuntimePromise: Promise<BillingRuntime> | undefined;

export function resetBillingRuntime(): void {
  sharedRuntimePromise = undefined;
}

export class AppUserAuthAdapter implements AuthAccountAdapter {
  private fallbackAuth: AuthAccountAdapter;

  constructor() {
    const demoToken = process.env.DEMO_BEARER_TOKEN || process.env.NEXT_PUBLIC_DEMO_BEARER_TOKEN || "demo-local-token";
    const demoSubject = process.env.DEMO_BEARER_SUBJECT || "demo-user";
    const demoEmail = process.env.DEMO_BEARER_EMAIL || "demo@example.com";
    this.fallbackAuth = new DemoBearerAuthAdapter(demoToken, demoSubject, demoEmail);
  }

  async authenticate(request: Request): Promise<AuthenticatedIdentity> {
    await ensureAuthTables();

    // 1. Check Bearer token or Cookie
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

    if (token) {
      const db = await getAuthDb();
      const res = await db.query<{ id: string; email: string }>(
        `SELECT u.id, u.email 
         FROM app_sessions s 
         JOIN app_users u ON s.user_id = u.id 
         WHERE s.token = $1 AND s.expires_at > now()`,
        [token]
      );

      if (res.rows.length > 0) {
        const user = res.rows[0];
        return {
          externalRef: `v1:user:${user.id}`,
          email: user.email,
        };
      }
    }

    // 2. Allow public catalog reading for unauthenticated visitors so pricing can display
    if (request.url.includes("/api/catalog")) {
      return {
        externalRef: "v1:guest:public-catalog",
        email: "guest@wooninjas.test",
      };
    }

    throw new AuthenticationError("Authentication required: please log in.");
  }
}

export async function getBillingRuntime(): Promise<BillingRuntime> {
  if (!sharedRuntimePromise) {
    sharedRuntimePromise = (async () => {
      await ensureAuthTables();
      const auth = new AppUserAuthAdapter();
      const creds = await getEffectiveStripeCredentials();
      const catalog = await loadPlanCatalogFromDb(
        process.env.STRIPE_PRICE_LOOKUP_PREFIX || "ent",
      );
      const mergedEnv: Record<string, string | undefined> = {
        ...process.env,
        ...(creds.secretKey ? { STRIPE_SECRET_KEY: creds.secretKey } : {}),
        ...(creds.publishableKey ? { NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: creds.publishableKey } : {}),
        ...(creds.webhookSecret ? { STRIPE_WEBHOOK_SECRET: creds.webhookSecret } : {}),
      };
      return createBillingRuntime({
        environment: mergedEnv,
        auth,
        catalog,
      });
    })();
  }
  return sharedRuntimePromise;
}

export async function customBillingRouteHandler(request: Request): Promise<Response> {
  try {
    const runtime = await getBillingRuntime();
    const response = await runtime.handler(request);
    const pathname = new URL(request.url).pathname;

    if (
      request.method === "GET" &&
      pathname === "/api/account" &&
      response.status === 200
    ) {
      const payload = (await response.json()) as Record<string, unknown>;
      if (payload.plan_key === "free") {
        const freeTier = await getFreeTierConfig();
        if (freeTier.enabled) {
          payload.entitlements = [
            ...freeTier.features.map((key) => ({
              key,
              label: FEATURE_LABELS[key] ?? key,
              value: true,
            })),
            ...Object.entries(freeTier.limits).map(([key, value]) => ({
              key,
              label: LIMIT_PRESENTATION[key]?.[0] ?? key,
              value,
              unit: LIMIT_PRESENTATION[key]?.[1] ?? undefined,
            })),
          ];
        }

        // Also surface Free Tier / Admin-adjusted credits_balance when subscription_status is 'none'
        try {
          const identity = await new AppUserAuthAdapter().authenticate(request);
          const db = await getAuthDb();
          const balRes = await db.query<{ credits_balance: string }>(
            `SELECT credits_balance::text FROM billing_accounts WHERE external_ref = $1`,
            [identity.externalRef],
          );
          const subAtoms = BigInt(balRes.rows[0]?.credits_balance ?? "0");
          if (subAtoms > 0n && payload.credits && typeof payload.credits === "object") {
            const creditsObj = payload.credits as Record<string, unknown>;
            const purchasedAtoms = BigInt(String(creditsObj.purchased_balance_atoms ?? "0"));
            const totalAtoms = subAtoms + purchasedAtoms;
            const toDec = (a: bigint) => {
              const whole = a / 1_000_000n;
              const frac = a % 1_000_000n;
              return frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(6, "0").replace(/0+$/, "")}`;
            };
            creditsObj.subscription_balance_atoms = subAtoms.toString();
            creditsObj.subscription_balance = toDec(subAtoms);
            creditsObj.balance_atoms = totalAtoms.toString();
            creditsObj.balance = toDec(totalAtoms);
          }
        } catch {
          // ignore if unauthenticated
        }
      }
      return new Response(JSON.stringify(payload), {
        status: response.status,
        headers: response.headers,
      });
    }

    return response;
  } catch (err: unknown) {
    console.error("Billing route handler error:", err);
    return new Response(JSON.stringify({ detail: "Billing service unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}
