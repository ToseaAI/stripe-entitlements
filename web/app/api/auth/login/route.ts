import { NextRequest, NextResponse } from "next/server";
import { loginUser } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, error: "Email and password are required." },
        { status: 400 }
      );
    }

    const { user, token } = await loginUser(email, password);

    const response = NextResponse.json({ ok: true, user, token });
    response.cookies.set("wn_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60, // 30 days
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid credentials";
    return NextResponse.json({ ok: false, error: message }, { status: 401 });
  }
}
