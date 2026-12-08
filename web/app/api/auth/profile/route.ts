import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, updateUserProfile } from "@/lib/auth-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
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

    if (!token) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const user = await getSessionUser(token);
    if (!user) {
      return NextResponse.json({ ok: false, error: "User session expired" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { name, companyName, wordpressSiteUrl } = body;

    const updated = await updateUserProfile(user.id, {
      name,
      companyName,
      wordpressSiteUrl,
    });

    return NextResponse.json({
      ok: true,
      message: "Profile updated successfully",
      user: updated,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update profile";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
