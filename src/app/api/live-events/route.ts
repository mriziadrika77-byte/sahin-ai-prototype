import { NextRequest, NextResponse } from "next/server";
import {
  clearLiveEvents,
  getLiveEvents,
  resolveLiveEvent,
} from "@/lib/liveStore";
import { formatRupiah } from "@/lib/receiptGenerator";
import { sendWhatsAppReply } from "@/lib/whatsapp";

export async function GET() {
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
    };

    if (!body.eventId || !body.action) {
      return NextResponse.json(
        { error: "eventId and action are required" },
        { status: 400 }
      );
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

export async function DELETE() {
  clearLiveEvents();
  return NextResponse.json({ ok: true });
}

