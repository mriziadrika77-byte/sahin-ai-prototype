import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import {
  downloadFonnteMedia,
  getFonnteConfig,
  normalizePhoneDigits,
  sendFonnteMessage,
} from "@/lib/fonnte";
import {
  addLiveMessage,
  addLiveTransaction,
  canSendAutoPrompt,
  getConversationReplyMode,
  getLiveMessages,
  getLiveSeenMaps,
  hasProcessedWebhookMessage,
  markWebhookMessageProcessed,
  recordAutoPromptSent,
} from "@/lib/liveDb";
import { generateWhatsAppAutoReply } from "@/lib/gemini";
import { extractReceiptWithGemini } from "@/lib/geminiOcr";
import { formatRupiah, generateReceiptSvgDataUrl } from "@/lib/receiptGenerator";
import { computeSimpleHash, runTripleLayerVerification } from "@/lib/verification";

function isWebhookAuthorized(req: NextRequest, body: Record<string, unknown>): boolean {
  const expectedSecret = process.env.WEBHOOK_SECRET?.trim();
  if (!expectedSecret) {
    return true;
  }

  const candidate =
    req.headers.get("x-webhook-secret")?.trim() ||
    new URL(req.url).searchParams.get("secret")?.trim() ||
    (typeof body.secret === "string" ? body.secret.trim() : "");

  if (!candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expectedSecret);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function parsePayload(req: NextRequest): Promise<Record<string, unknown>> {
  const contentType = req.headers.get("content-type") || "";
  if (
    contentType.includes("application/x-www-form-urlencoded") ||
    contentType.includes("multipart/form-data")
  ) {
    const form = await req.formData();
    const obj: Record<string, unknown> = {};
    form.forEach((value, key) => {
      obj[key] = typeof value === "string" ? value : value.name;
    });
    return obj;
  }
  return (await req.json()) as Record<string, unknown>;
}

function nowTimeStr(): string {
  return new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function GET() {
  const { token, businessNumber } = getFonnteConfig();
  return NextResponse.json({
    ok: true,
    service: "Sahin AI Fonnte Webhook",
    businessNumber,
    configured: Boolean(token),
    webhookProtected: Boolean(process.env.WEBHOOK_SECRET?.trim()),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await parsePayload(req);

    if (!isWebhookAuthorized(req, body)) {
      return NextResponse.json({ error: "Unauthorized webhook request" }, { status: 401 });
    }

    const rawSender = String(body.sender || body.pengirim || "").trim();
    const senderPhone = normalizePhoneDigits(rawSender);
    if (!senderPhone || senderPhone.length < 8) {
      return NextResponse.json({ error: "Invalid or missing sender" }, { status: 400 });
    }

    const { businessNumber } = getFonnteConfig();
    const isFromMe =
      body.fromMe === true ||
      body.fromMe === "true" ||
      senderPhone === businessNumber;
    const isGroup =
      body.isGroup === true ||
      body.isGroup === "true" ||
      String(body.sender || "").endsWith("@g.us");

    if (isFromMe || isGroup) {
      return NextResponse.json({ status: "ignored_self_or_group" }, { status: 200 });
    }

    const senderName =
      String(body.name || body.pushname || "").trim() || `Pelanggan (${senderPhone})`;
    const caption = String(body.message || body.pesan || "").trim();
    const mediaUrl = String(body.url || body.file || "").trim();
    const incomingId = String(body.id || body.message_id || "").trim();

    const timeBucket = Math.floor(Date.now() / 60000);
    const dedupeKey = incomingId
      ? `fonnte:${incomingId}`
      : `fonnte:${createHash("sha256")
          .update(`${senderPhone}|${caption}|${mediaUrl}|${timeBucket}`)
          .digest("hex")
          .slice(0, 24)}`;

    if (hasProcessedWebhookMessage(dedupeKey)) {
      return NextResponse.json({ status: "duplicate_ignored" }, { status: 200 });
    }
    markWebhookMessageProcessed(dedupeKey);

    // Record incoming message in persistent encrypted DB
    addLiveMessage({
      id: `msg-in-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      senderPhone,
      senderName,
      direction: "in",
      text: caption || (mediaUrl ? "[Mengirim lampiran bukti transfer]" : ""),
      mediaUrl: mediaUrl || undefined,
      timestamp: nowTimeStr(),
      createdAt: Date.now(),
      messageId: incomingId || undefined,
    });

    const replyMode = getConversationReplyMode(senderPhone);
    const hasNominalInText = /\b\d{4,9}\b/.test(
      caption.replace(/[.,](?=\d{3}\b)/g, "")
    );

    // 1. Conversational text message (no media & no payment nominal)
    if (!mediaUrl && !hasNominalInText) {
      if (replyMode === "manual") {
        return NextResponse.json({ status: "saved_manual_mode" }, { status: 200 });
      }

      if (canSendAutoPrompt(senderPhone)) {
        const history = getLiveMessages()
          .filter((m) => m.senderPhone === senderPhone)
          .map((m) => ({ direction: m.direction, text: m.text }));

        const aiReply = await generateWhatsAppAutoReply({
          senderName,
          latestMessage: caption || "Halo",
          history,
        });

        await sendFonnteMessage({ target: senderPhone, message: aiReply });
        recordAutoPromptSent(senderPhone);
        addLiveMessage({
          id: `msg-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          senderPhone,
          senderName: "Sahin AI Agent",
          direction: "out",
          text: aiReply,
          timestamp: nowTimeStr(),
          createdAt: Date.now(),
        });
      }
      return NextResponse.json({ status: "replied_prompt" }, { status: 200 });
    }

    // 2. Media download & validation (type + size <= 10MB)
    let downloadedMedia: { buffer: Buffer; mimeType: string } | null = null;
    if (mediaUrl) {
      const mediaResult = await downloadFonnteMedia(mediaUrl);
      if (!mediaResult.ok) {
        const rejectMediaMsg = `Mohon maaf Kak ${senderName}, file tidak dapat diproses: ${mediaResult.reason}`;
        await sendFonnteMessage({ target: senderPhone, message: rejectMediaMsg });
        addLiveMessage({
          id: `msg-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          senderPhone,
          senderName: "Sahin AI Agent",
          direction: "out",
          text: rejectMediaMsg,
          timestamp: nowTimeStr(),
          createdAt: Date.now(),
        });
        return NextResponse.json(
          { status: "rejected_media", reason: mediaResult.reason },
          { status: 200 }
        );
      }
      downloadedMedia = {
        buffer: mediaResult.buffer,
        mimeType: mediaResult.mimeType,
      };
    }

    // 3. Gemini Vision OCR & forensics
    const ocr = await extractReceiptWithGemini({
      imageBuffer: downloadedMedia?.buffer,
      mimeType: downloadedMedia?.mimeType,
      fallbackText: caption,
    });

    if (downloadedMedia && (!ocr.isReceipt || !ocr.isClear)) {
      const unclearReply = !ocr.isReceipt
        ? `Mohon maaf Kak ${senderName}, gambar yang dikirim sepertinya bukan bukti transfer (${ocr.alasan || "tidak dikenali"}). Silakan kirimkan foto/dokumen struk transfer bank atau e-wallet yang valid.`
        : `Mohon maaf Kak ${senderName}, gambar bukti transfer terlalu buram/kurang jelas sehingga nominal tidak terbaca akurat. Silakan kirim ulang foto bukti transfer yang lebih jelas.`;

      await sendFonnteMessage({ target: senderPhone, message: unclearReply });
      addLiveMessage({
        id: `msg-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        senderPhone,
        senderName: "Sahin AI Agent",
        direction: "out",
        text: unclearReply,
        timestamp: nowTimeStr(),
        createdAt: Date.now(),
      });
      return NextResponse.json(
        { status: "unclear_or_not_receipt", isReceipt: ocr.isReceipt, isClear: ocr.isClear },
        { status: 200 }
      );
    }

    const imageHash = downloadedMedia
      ? `sha256:${createHash("sha256")
          .update(downloadedMedia.buffer)
          .digest("hex")
          .slice(0, 16)}`
      : computeSimpleHash(`fonnte:${senderPhone}:${caption}:${Date.now()}`);

    const previewUrl = downloadedMedia
      ? `data:${downloadedMedia.mimeType};base64,${downloadedMedia.buffer.toString("base64")}`
      : generateReceiptSvgDataUrl({
          bank: ocr.bank,
          nominal: ocr.nominal,
          namaPengirim: ocr.namaPengirim || senderName,
          noReferensi:
            ocr.noReferensi ||
            `${ocr.bank.slice(0, 3).toUpperCase()}-WA-${String(ocr.nominal)}`,
          waktu: `${nowTimeStr()} WIB`,
        });

    const { seenHashes, seenRefs } = getLiveSeenMaps();

    const result = runTripleLayerVerification(
      {
        namaPemesan: senderName,
        namaPengirim: ocr.namaPengirim || senderName,
        jenisPesanan: caption || "Pesanan via WhatsApp Live",
        nominalKlaim: ocr.nominal,
        bank: ocr.bank,
        noReferensi: ocr.noReferensi || (ocr.indikasiManipulasi ? "FAKE-GEMINI" : undefined),
        imageHash,
        receiptPreviewUrl: previewUrl,
        isLiveMode: true,
      },
      seenHashes,
      seenRefs
    );

    // Honest status mapping (no auto-approve without real bank mutation)
    let statusLabel = "Menunggu Verifikasi Pembayaran";
    if (result.layer1.isDuplicate) {
      statusLabel = "Bukti Transfer Duplikat";
    } else if (!result.layer2.passed || ocr.indikasiManipulasi) {
      statusLabel = "Indikasi Bukti Transfer Mencurigakan";
    } else {
      statusLabel = "Membutuhkan Pemeriksaan Manual";
    }

    const txId = `wa-live-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const liveWaReply =
      `Terima kasih Kak ${senderName}. Bukti transfer telah diterima oleh Sahin AI.\n` +
      `• ID Transaksi: ${result.transactionId}\n` +
      `• Bank / Nominal: ${result.bank} • ${formatRupiah(result.nominalKlaim)}\n` +
      (ocr.noReferensi ? `• No. Referensi: ${ocr.noReferensi}\n` : "") +
      `• Status: ${statusLabel} (menunggu konfirmasi pemilik toko).`;

    result.waReply = liveWaReply;

    addLiveTransaction({
      id: txId,
      provider: "fonnte",
      senderPhone,
      senderName,
      caption: caption || `${ocr.bank} ${formatRupiah(ocr.nominal)}`,
      verification: result,
      status: result.decision,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const sendRes = await sendFonnteMessage({
      target: senderPhone,
      message: liveWaReply,
    });

    addLiveMessage({
      id: `msg-out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      senderPhone,
      senderName: "Sahin AI Agent",
      direction: "out",
      text: liveWaReply,
      timestamp: nowTimeStr(),
      createdAt: Date.now(),
    });

    return NextResponse.json(
      {
        status: "processed",
        statusLabel,
        transactionId: result.transactionId,
        decision: result.decision,
        ocrSource: ocr.ocrSource,
        waSent: sendRes.ok,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Webhook Fonnte Error]", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
