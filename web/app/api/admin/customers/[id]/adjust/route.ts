import { NextRequest, NextResponse } from "next/server";
import { adjustCustomerCredits } from "@/lib/admin-api";
import { authenticateAdminRequest } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await authenticateAdminRequest(request);
  if (!admin) {
    return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
  }
  try {
    const { id } = await params;
    const body = await request.json();
    const amount = Number(body.amount);
    const reason = typeof body.reason === "string" ? body.reason : "Manual admin adjustment";

    if (isNaN(amount) || amount === 0) {
      return NextResponse.json({ error: "Amount must be a non-zero number" }, { status: 400 });
    }

    const result = await adjustCustomerCredits(id, amount, reason);
    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to adjust credits";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
