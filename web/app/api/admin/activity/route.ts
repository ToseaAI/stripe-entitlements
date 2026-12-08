import { NextRequest, NextResponse } from "next/server";
import { fetchAdminActivity } from "@/lib/admin-api";
import { authenticateAdminRequest } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }
  try {
    const activity = await fetchAdminActivity();
    return NextResponse.json(activity);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load activity";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
