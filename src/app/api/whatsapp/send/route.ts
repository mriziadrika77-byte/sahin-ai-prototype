import { NextRequest, NextResponse } from "next/server";
import { isDashboardAuthConfigured, isRequestAuthenticated } from "@/lib/auth";
import { normalizePhoneDigits, sendFonnteMessage } from "@/lib/fonnte";
import { addLiveMessage } from "@/lib/liveDb";

export async function POST(req: NextRequest) {
  if (isDashboardAuthConfigured() && !(await isRequestAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { target?: string; message?: string };
    const target = normalizePhoneDigits(String(body.target || ""));
    const message = String(body.message || "").trim();

    if (!target || target.length < 8 || !message) {
      return NextResponse.json(
        { error: "Target phone and message are required" },
        { status: 400 }
      );
    }

    const result = await sendFonnteMessage({ target, message });
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error || "Failed to send message" },
        { status: 502 }
      );
    }

    addLiveMessage({
      id: `msg-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      senderPhone: target,
      senderName: "Pemilik Toko",
      direction: "out",
      text: message,
      timestamp: new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      createdAt: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[WhatsApp Send Error]", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
