import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  isDashboardAuthConfigured,
  verifyAdminPassword,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  if (!isDashboardAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          "DASHBOARD_ADMIN_PASSWORD belum diatur di environment server (.env).",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as { password?: string };
    const password = String(body.password || "");

    if (!verifyAdminPassword(password)) {
      return NextResponse.json(
        { error: "Password dashboard salah." },
        { status: 401 }
      );
    }

    const token = createSessionToken("owner");
    const isHttps = req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
    const res = NextResponse.json({ authenticated: true });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
