import { NextRequest, NextResponse } from "next/server";
import { isDashboardAuthConfigured, isRequestAuthenticated } from "@/lib/auth";
import { sendFonnteMessage } from "@/lib/fonnte";
import {
  addLiveMessage,
  clearLiveDb,
  ConversationReplyMode,
  getConversationsMeta,
  getLiveMessages,
  getLiveTransactions,
  markConversationRead,
  resolveLiveTransaction,
  setConversationReplyMode,
} from "@/lib/liveDb";
import {
  clearLiveEvents,
  getLiveEvents,
  resolveLiveEvent,
} from "@/lib/liveStore";
import { formatRupiah } from "@/lib/receiptGenerator";
import { sendWhatsAppReply } from "@/lib/whatsapp";

export async function GET(req: NextRequest) {
  const mode = new URL(req.url).searchParams.get("mode");

  if (mode === "live") {
    if (isDashboardAuthConfigured() && !(await isRequestAuthenticated())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      {
        events: getLiveTransactions(),
        messages: getLiveMessages(),
        conversations: getConversationsMeta(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { events: getLiveEvents() },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      eventId?: string;
      action?: "approve" | "reject";
      mode?: "demo" | "live";
    };

    if (!body.eventId || !body.action) {
      return NextResponse.json(
        { error: "eventId and action are required" },
        { status: 400 }
      );
    }

    if (body.mode === "live") {
      if (isDashboardAuthConfigured() && !(await isRequestAuthenticated())) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      const updated = resolveLiveTransaction(body.eventId, body.action);
      if (!updated) {
        return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
      }

      const v = updated.verification;
      const replyText =
        body.action === "approve"
          ? `✅ Pembayaran ${formatRupiah(
              v.nominalKlaim
            )} telah diverifikasi & disetujui oleh pemilik toko. Pesanan ${
              v.jenisPesanan
            } segera diproses. Terima kasih!`
          : `Mohon maaf Kak ${v.namaPemesan}, bukti transfer ${formatRupiah(
              v.nominalKlaim
            )} belum dapat kami validasi di mutasi rekening toko. Silakan kirimkan bukti transfer asli atau hubungi admin jika ada kendala.`;

      const sendResult = await sendFonnteMessage({
        target: updated.senderPhone,
        message: replyText,
      });

      addLiveMessage({
        id: `msg-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        senderPhone: updated.senderPhone,
        senderName: "Sahin AI Agent",
        direction: "out",
        text: replyText,
        timestamp: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        createdAt: Date.now(),
      });

      return NextResponse.json({
        event: updated,
        waSent: sendResult,
      });
    }

    const updated = resolveLiveEvent(body.eventId, body.action);
    if (!updated) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const v = updated.verification;
    const replyText =
      body.action === "approve"
        ? `✅ Pembayaran ${formatRupiah(
            v.nominalKlaim
          )} telah diverifikasi & disetujui oleh pemilik toko. Pesanan ${
            v.jenisPesanan
          } segera diproses. Terima kasih!`
        : `Mohon maaf Kak ${v.namaPemesan}, bukti transfer ${formatRupiah(
            v.nominalKlaim
          )} belum dapat kami validasi di mutasi rekening toko. Silakan kirimkan bukti transfer asli atau hubungi admin jika ada kendala.`;

    const sendResult = await sendWhatsAppReply(
      updated.provider,
      updated.senderPhone,
      replyText
    );

    return NextResponse.json({
      event: updated,
      waSent: sendResult,
    });
  } catch (error) {
    console.error("[Live Events POST Error]", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  if (isDashboardAuthConfigured() && !(await isRequestAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      senderPhone?: string;
      replyMode?: ConversationReplyMode;
      markRead?: boolean;
    };

    if (!body.senderPhone) {
      return NextResponse.json(
        { error: "senderPhone is required" },
        { status: 400 }
      );
    }

    if (body.replyMode === "auto" || body.replyMode === "manual") {
      setConversationReplyMode(body.senderPhone, body.replyMode);
    }

    if (body.markRead) {
      markConversationRead(body.senderPhone);
    }

    return NextResponse.json({
      ok: true,
      conversations: getConversationsMeta(),
    });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const mode = new URL(req.url).searchParams.get("mode");
  if (mode === "live") {
    if (isDashboardAuthConfigured() && !(await isRequestAuthenticated())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    clearLiveDb();
    return NextResponse.json({ ok: true, mode: "live" });
  }

  clearLiveEvents();
  return NextResponse.json({ ok: true, mode: "demo" });
}
