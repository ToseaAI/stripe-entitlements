import { NextRequest, NextResponse } from "next/server";
import { fetchAdminCustomers } from "@/lib/admin-api";
import { authenticateAdminRequest } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }
  try {
    const customers = await fetchAdminCustomers();
    return NextResponse.json(customers);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load customers";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
