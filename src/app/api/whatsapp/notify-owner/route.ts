import { NextRequest, NextResponse } from "next/server";
import { getFonnteConfig, normalizePhoneDigits, sendFonnteMessage } from "@/lib/fonnte";
import { formatRupiah } from "@/lib/receiptGenerator";
import { createSignedTempMediaUrl } from "@/lib/tempMedia";
import { VerificationResult } from "@/types/sahin";

const ALLOWED_ATTACHMENT_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

function parseDataUrlAttachment(dataUrl?: string): {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
} | null {
  if (!dataUrl || !dataUrl.startsWith("data:")) return null;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;

  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_ATTACHMENT_MIMES.has(mimeType)) {
    return null;
  }

  const buffer = Buffer.from(match[2], "base64");
  if (buffer.byteLength === 0 || buffer.byteLength > 10 * 1024 * 1024) {
    return null;
  }

  const ext =
    mimeType === "application/pdf"
      ? "pdf"
      : mimeType === "image/png"
        ? "png"
        : mimeType === "image/webp"
          ? "webp"
          : "jpg";

  return {
    buffer,
    mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
    fileName: `bukti-transfer.${ext}`,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      verification?: VerificationResult;
      isDP?: boolean;
      simulateBankDelay?: boolean;
    };

    const v = body.verification;
    if (!v || !v.namaPemesan || !v.jenisPesanan) {
      return NextResponse.json(
        { ok: false, error: "Data verifikasi transaksi tidak lengkap." },
        { status: 400 }
      );
    }

    const { businessNumber } = getFonnteConfig();
    const target = normalizePhoneDigits(
      process.env.WHATSAPP_NOTIFY_TARGET?.trim() || businessNumber
    );
    const overrideToken = process.env.FONNTE_NOTIFY_TOKEN?.trim() || undefined;

    let statusText = "Menunggu Verifikasi Pembayaran";
    if (v.decision === "AUTO_APPROVED") {
      statusText = body.isDP
        ? "DP Terverifikasi (Simulasi Mutasi)"
        : "Pembayaran Terverifikasi (Simulasi Mutasi)";
    } else if (v.layer1?.isDuplicate) {
      statusText = "Bukti Transfer Duplikat — Membutuhkan Pemeriksaan Manual";
    } else if (!v.layer2?.passed) {
      statusText = "Indikasi Bukti Transfer Mencurigakan — Pemeriksaan Manual";
    } else if (v.decision === "PENDING_RECHECK") {
      statusText = "Menunggu Sinkronisasi Mutasi Bank (Delay)";
    } else {
      statusText = "Membutuhkan Pemeriksaan Manual";
    }

    const attachment = parseDataUrlAttachment(v.receiptPreviewUrl);

    const lines = [
      "PESANAN BARU — TOKO BERKAH JAYA",
      "",
      `Nama: ${v.namaPemesan}`,
      `Pesanan: ${v.jenisPesanan}`,
      `Nominal: ${formatRupiah(v.nominalKlaim)}${body.isDP ? " (DP)" : ""}`,
      `Bank: ${v.bank}`,
      `No. Referensi: ${v.noReferensi || "-"}`,
      `ID Transaksi: ${v.transactionId}`,
      "",
      attachment
        ? "Bukti transfer terlampir."
        : "Bukti transfer: (dikirim via form website tanpa file gambar upload).",
      "",
      `Status: ${statusText}.`,
      `Analisis Gemini & Triple-Layer:`,
      `• Lapis 1 (Duplikat): ${v.layer1.isDuplicate ? "DUPLIKAT" : "UNIK"}`,
      `• Lapis 2 (Forensik ELA): ${v.layer2.elaStatus} (Risiko ${v.layer2.riskScore}%)`,
      `• Lapis 3 (Mutasi): ${v.layer3.matchStatus}`,
    ];

    const appBaseUrl = process.env.APP_BASE_URL?.trim() || "";
    const canUseSignedUrl = Boolean(attachment && appBaseUrl.startsWith("https://"));
    const signedMediaUrl =
      attachment && canUseSignedUrl
        ? createSignedTempMediaUrl({
            baseUrl: appBaseUrl,
            buffer: attachment.buffer,
            mimeType: attachment.mimeType,
            fileName: attachment.fileName,
          })
        : undefined;

    const sendRes = await sendFonnteMessage({
      target,
      message: lines.join("\n"),
      url: signedMediaUrl,
      fileBuffer: signedMediaUrl ? undefined : attachment?.buffer,
      fileName: attachment?.fileName,
      fileMimeType: signedMediaUrl ? undefined : attachment?.mimeType,
      overrideToken,
    });

    if (!sendRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          target,
          error: sendRes.error || "Gagal mengirim notifikasi ke Fonnte.",
          detail: sendRes.detail,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      target,
      hasAttachment: Boolean(attachment),
      messageId: sendRes.messageId,
      process: sendRes.process,
      detail: sendRes.detail,
    });
  } catch (error) {
    console.error("[Notify Owner Error]", error);
    return NextResponse.json(
      { ok: false, error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
