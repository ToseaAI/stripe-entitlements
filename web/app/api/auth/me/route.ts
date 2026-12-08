import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    let token = request.cookies.get("wn_session")?.value;
    if (!token) {
      const authHeader = request.headers.get("authorization");
      if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
        token = authHeader.slice(7).trim();
      }
    }

    if (!token) {
      return NextResponse.json({ authenticated: false, user: null });
    }

    const user = await getSessionUser(token);
    if (!user) {
      return NextResponse.json({ authenticated: false, user: null });
    }

    return NextResponse.json({ authenticated: true, user });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error checking session";
    return NextResponse.json({ authenticated: false, error: message }, { status: 500 });
  }
}
