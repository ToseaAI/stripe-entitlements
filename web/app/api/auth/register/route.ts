import { NextRequest, NextResponse } from "next/server";
import { registerUser } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, name, companyName, wordpressSiteUrl } = body;

    const { user, token } = await registerUser({
      email,
      password,
      name,
      companyName,
      wordpressSiteUrl,
    });

    const response = NextResponse.json({ ok: true, user, token });
    // Set cookie
    response.cookies.set("wn_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60, // 30 days
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to register";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
