import { NextRequest, NextResponse } from "next/server";
import { fetchAdminCustomerDetail } from "@/lib/admin-api";
import { authenticateAdminRequest } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }
  try {
    const { id } = await params;
    const detail = await fetchAdminCustomerDetail(id);
    if (!detail) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }
    return NextResponse.json(detail);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load customer details";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
