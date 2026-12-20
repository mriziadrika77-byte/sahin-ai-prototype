import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import {
  computeSimpleHash,
  runTripleLayerVerification,
} from "@/lib/verification";
import { generateReceiptSvgDataUrl } from "@/lib/receiptGenerator";
import { extractReceiptWithGemini } from "@/lib/geminiOcr";
import {
  addLiveEvent,
  getWebhookSeenMaps,
  WhatsAppProvider,
} from "@/lib/liveStore";
import {
  downloadImageFromUrl,
  downloadWhatsAppMedia,
  sendWhatsAppReply,
} from "@/lib/whatsapp";

async function parseIncomingPayload(req: NextRequest): Promise<Record<string, unknown>> {
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const obj: Record<string, unknown> = {};
    form.forEach((v, k) => {
      obj[k] = typeof v === "string" ? v : v.name;
    });
    return obj;
  }
  return (await req.json()) as Record<string, unknown>;
}

/**
 * GET /api/webhook/whatsapp
 * Endpoint verifikasi Webhook dari Meta WhatsApp Cloud API.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expectedToken =
    process.env.WHATSAPP_VERIFY_TOKEN || "sahin-ai-verify-token";

  if (mode === "subscribe" && token === expectedToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ status: "ok", service: "Sahin AI Webhook" });
}

/**
 * POST /api/webhook/whatsapp
 * Auto-detects Meta WhatsApp Cloud API & Fonnte payloads.
 * Runs Gemini OCR (if configured) + Triple-Layer Verification,
 * syncs to Seller Dashboard via liveStore, and replies automatically to WA.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await parseIncomingPayload(req);

    let provider: WhatsAppProvider = "meta";
    let from = "";
    let senderName = "";
    let caption = "";
    let hasImage = false;
    let downloadedMedia: { buffer: Buffer; mimeType: string } | null = null;
    let fallbackMediaId = "";

    // 1. Detect Meta Cloud API format
    const metaEntry = (body?.entry as Array<Record<string, unknown>> | undefined)?.[0];
    const metaChanges = (metaEntry?.changes as Array<Record<string, unknown>> | undefined)?.[0];
    const metaValue = metaChanges?.value as Record<string, unknown> | undefined;
    const metaMessage = (metaValue?.messages as Array<Record<string, unknown>> | undefined)?.[0];

    if (metaMessage) {
      provider = "meta";
      from = String(metaMessage.from || "");
      const contacts = metaValue?.contacts as Array<{ profile?: { name?: string } }> | undefined;
      senderName = contacts?.[0]?.profile?.name || `Pelanggan (${from})`;

      if (metaMessage.type === "image") {
        hasImage = true;
        const imgObj = metaMessage.image as { id?: string; caption?: string } | undefined;
        fallbackMediaId = String(imgObj?.id || "");
        caption = String(imgObj?.caption || "");
        if (fallbackMediaId) {
          downloadedMedia = await downloadWhatsAppMedia(fallbackMediaId);
        }
      } else {
        const textObj = metaMessage.text as { body?: string } | undefined;
        caption = String(textObj?.body || "");
      }
    } else if (body?.sender) {
      // 2. Detect Fonnte format
      provider = "fonnte";
      from = String(body.sender || "");
      senderName = String(body.name || `Pelanggan (${from})`);
      caption = String(body.message || "");
      const mediaUrl = body.url ? String(body.url) : "";

      if (mediaUrl) {
        hasImage = true;
        fallbackMediaId = mediaUrl;
        downloadedMedia = await downloadImageFromUrl(mediaUrl);
      } else if (/\d{4,9}/.test(caption)) {
        // Also allow text-only claim with nominal for quick Fonnte testing
        hasImage = true;
        fallbackMediaId = `text-${Date.now()}`;
      }
    } else {
      return NextResponse.json({ status: "ignored" }, { status: 200 });
    }

    if (!hasImage) {
      await sendWhatsAppReply(
        provider,
        from,
        "Halo Kak! Silakan kirimkan *foto bukti transfer* disertai nominal & pesanan Anda (contoh: `185000 BCA Paket Hampers`) agar Sahin AI bisa memverifikasi otomatis."
      );
      return NextResponse.json({ status: "replied_prompt" }, { status: 200 });
    }

    const ocr = await extractReceiptWithGemini({
      imageBuffer: downloadedMedia?.buffer,
      mimeType: downloadedMedia?.mimeType,
      fallbackText: caption,
    });

    const imageHash = downloadedMedia
      ? `sha256:${createHash("sha256")
          .update(downloadedMedia.buffer)
          .digest("hex")
          .slice(0, 16)}`
      : computeSimpleHash(`${provider}:${from}:${fallbackMediaId}`);

    const previewUrl = downloadedMedia
      ? `data:${downloadedMedia.mimeType};base64,${downloadedMedia.buffer.toString("base64")}`
      : generateReceiptSvgDataUrl({
          bank: ocr.bank,
          nominal: ocr.nominal,
          namaPengirim: ocr.namaPengirim || senderName,
          noReferensi:
            ocr.noReferensi ||
            `${ocr.bank.slice(0, 3).toUpperCase()}-WA-${String(ocr.nominal)}`,
          waktu: new Date().toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
          }) + " WIB",
        });

    const { seenHashes, seenRefs } = getWebhookSeenMaps();

    const result = runTripleLayerVerification(
      {
        namaPemesan: senderName,
        namaPengirim: ocr.namaPengirim || senderName,
        jenisPesanan: caption || "Pesanan via WhatsApp Live",
        nominalKlaim: ocr.nominal,
        bank: ocr.bank,
        noReferensi: ocr.noReferensi,
        imageHash,
        receiptPreviewUrl: previewUrl,
      },
      seenHashes,
      seenRefs
    );

    addLiveEvent({
      id: `wa-evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      provider,
      senderPhone: from,
      senderName,
      caption: caption || `${ocr.bank} ${ocr.nominal}`,
      verification: result,
      status: result.decision,
      createdAt: Date.now(),
    });

    await sendWhatsAppReply(provider, from, result.waReply);

    return NextResponse.json(
      {
        status: "processed",
        provider,
        ocrSource: ocr.ocrSource,
        transactionId: result.transactionId,
        decision: result.decision,
        waReply: result.waReply,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Webhook WhatsApp Error]", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
