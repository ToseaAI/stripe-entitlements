import { NextRequest, NextResponse } from "next/server";
import { logoutUser } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    let token = request.cookies.get("wn_session")?.value;
    if (!token) {
      const authHeader = request.headers.get("authorization");
      if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
        token = authHeader.slice(7).trim();
      }
    }

    if (token) {
      await logoutUser(token);
    }

    const response = NextResponse.json({ ok: true, message: "Logged out successfully" });
    response.cookies.set("wn_session", "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error logging out";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
