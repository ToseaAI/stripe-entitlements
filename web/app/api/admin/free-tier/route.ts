import { NextRequest, NextResponse } from "next/server";
import {
  PLAN_LIMITS,
  normalizePlanFeatures,
  normalizePlanLimits,
} from "@tosea/stripe-entitlements";
import { authenticateAdminRequest } from "@/lib/auth-service";
import { getFreeTierConfig, saveFreeTierConfig } from "@/lib/free-tier";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json(
      { error: "Access denied. Administrator privileges required." },
      { status: 403 },
    );
  }
  try {
    const freeTier = await getFreeTierConfig();
    return NextResponse.json({ freeTier });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load free tier config";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json(
      { error: "Access denied. Administrator privileges required." },
      { status: 403 },
    );
  }
  try {
    const body = (await request.json()) as {
      enabled?: unknown;
      welcome_credits?: unknown;
      features?: unknown;
      limits?: Record<string, unknown>;
    };

    const welcomeCredits = Number(body.welcome_credits ?? 0);
    if (!Number.isInteger(welcomeCredits) || welcomeCredits < 0) {
      return NextResponse.json(
        { error: "Welcome credits must be an integer >= 0." },
        { status: 400 },
      );
    }

    const rawLimits =
      body.limits !== null &&
      body.limits !== undefined &&
      typeof body.limits === "object" &&
      !Array.isArray(body.limits)
        ? body.limits
        : {};
    for (const def of PLAN_LIMITS) {
      const rawVal = rawLimits[def.key];
      if (rawVal !== undefined && rawVal !== null && rawVal !== "") {
        const parsed = Number(rawVal);
        if (!Number.isInteger(parsed) || parsed < def.min) {
          return NextResponse.json(
            { error: `${def.label} must be an integer >= ${def.min}.` },
            { status: 400 },
          );
        }
      }
    }

    const saved = await saveFreeTierConfig({
      enabled: body.enabled !== false,
      welcome_credits: welcomeCredits,
      features: normalizePlanFeatures(body.features),
      limits: normalizePlanLimits(rawLimits),
    });

    return NextResponse.json({
      ok: true,
      message: "Free tier settings saved successfully.",
      freeTier: saved,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to save free tier config";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
