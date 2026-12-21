import { GoogleGenAI } from "@google/genai";

export type GeminiConnectionStatus =
  | "Gemini Connected"
  | "Gemini Error"
  | "Configuration Required";

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return { apiKey, model };
}

function getClient(): { ai: GoogleGenAI; model: string } | null {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) return null;
  return { ai: new GoogleGenAI({ apiKey }), model };
}

const globalForGeminiCache = globalThis as unknown as {
  __sahinGeminiStatusCache?: {
    status: GeminiConnectionStatus;
    detail: string;
    model: string;
    checkedAt: number;
  };
};

export async function checkGeminiConnection(force = false): Promise<{
  status: GeminiConnectionStatus;
  detail: string;
  model: string;
}> {
  const { apiKey, model } = getGeminiConfig();
  if (!apiKey) {
    return {
      status: "Configuration Required",
      detail: "GEMINI_API_KEY belum dikonfigurasi.",
      model,
    };
  }

  const cached = globalForGeminiCache.__sahinGeminiStatusCache;
  if (!force && cached && Date.now() - cached.checkedAt < 60_000) {
    return {
      status: cached.status,
      detail: cached.detail,
      model: cached.model,
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.get({ model });
    const result = {
      status: "Gemini Connected" as GeminiConnectionStatus,
      detail: `Terhubung ke ${res.name || model}.`,
      model,
    };
    globalForGeminiCache.__sahinGeminiStatusCache = {
      ...result,
      checkedAt: Date.now(),
    };
    return result;
  } catch (err) {
    const result = {
      status: "Gemini Error" as GeminiConnectionStatus,
      detail:
        err instanceof Error
          ? `Gagal terhubung ke Gemini (${model}): ${err.message}`
          : "Gagal terhubung ke Gemini API.",
      model,
    };
    globalForGeminiCache.__sahinGeminiStatusCache = {
      ...result,
      checkedAt: Date.now(),
    };
    return result;
  }
}

export interface GeminiReceiptAnalysis {
  isReceipt: boolean;
  isClear: boolean;
  bank: string;
  nominal: number;
  namaPengirim: string;
  namaPenerima: string;
  tanggalWaktu: string;
  noReferensi: string;
  indikasiManipulasi: boolean;
  alasan: string;
}

export async function analyzeReceiptWithGemini(params: {
  imageBase64: string;
  mimeType: string;
  caption?: string;
}): Promise<GeminiReceiptAnalysis> {
  const client = getClient();
  if (!client) {
    throw new Error("GEMINI_API_KEY belum dipasang di Environment Variables.");
  }

  const prompt = `Kamu adalah sistem OCR & forensik verifikasi pembayaran UMKM Indonesia (Sahin AI).
Analisis gambar ini secara akurat dan kembalikan HANYA JSON valid dengan format persis berikut:
{
  "isReceipt": boolean,
  "isClear": boolean,
  "bank": "BCA" | "Mandiri" | "BRI" | "SeaBank" | "DANA" | "GoPay" | "BNI" | "Lainnya",
  "nominal": number,
  "namaPengirim": string,
  "namaPenerima": string,
  "tanggalWaktu": string,
  "noReferensi": string,
  "indikasiManipulasi": boolean,
  "alasan": string
}

Aturan WAJIB:
- Jika gambar BUKAN bukti transfer bank/e-wallet/QRIS (misal: foto biasa, selfie, dokumen lain), set "isReceipt": false dan jelaskan di "alasan".
- Jika gambar terlalu buram, terpotong, atau angka nominal tidak terbaca dengan jelas, set "isClear": false, "nominal": 0, dan JANGAN mengarang angka atau nama.
- "nominal" harus berupa angka bulat murni tanpa titik/koma/Rp (contoh: 185000).
- Jika nama pengirim, penerima, tanggalWaktu, atau noReferensi tidak terlihat jelas, isi "".
- Set "indikasiManipulasi": true hanya jika terlihat kejanggalan visual nyata (font berbeda, potongan tempelan tidak wajar, nominal bertumpuk).${
    params.caption ? `\nCatatan/pesan pembeli: "${params.caption}"` : ""
  }`;

  const response = await client.ai.models.generateContent({
    model: client.model,
    contents: [
      prompt,
      {
        inlineData: {
          mimeType: params.mimeType || "image/jpeg",
          data: params.imageBase64,
        },
      },
    ],
    config: {
      responseMimeType: "application/json",
    },
  });

  const rawText = response.text?.trim() || "";
  if (!rawText) {
    throw new Error("Gemini tidak mengembalikan respons JSON.");
  }

  const parsed = JSON.parse(rawText) as Partial<GeminiReceiptAnalysis>;
  return {
    isReceipt: Boolean(parsed.isReceipt),
    isClear: parsed.isClear !== false,
    bank: String(parsed.bank || "Lainnya"),
    nominal: typeof parsed.nominal === "number" ? Math.round(parsed.nominal) : 0,
    namaPengirim: String(parsed.namaPengirim || ""),
    namaPenerima: String(parsed.namaPenerima || ""),
    tanggalWaktu: String(parsed.tanggalWaktu || ""),
    noReferensi: String(parsed.noReferensi || ""),
    indikasiManipulasi: Boolean(parsed.indikasiManipulasi),
    alasan: String(parsed.alasan || ""),
  };
}

export async function generateWhatsAppAutoReply(params: {
  senderName: string;
  latestMessage: string;
  history: Array<{ direction: "in" | "out"; text: string }>;
}): Promise<string> {
  const fallback =
    "Halo Kak! Terima kasih telah menghubungi Toko Berkah Jaya (Sahin AI).\nSilakan kirimkan *Nama Pemesan*, *Detail Pesanan*, dan *Foto Bukti Transfer* agar dapat kami proses verifikasi pembayaran.";

  const client = getClient();
  if (!client) {
    return fallback;
  }

  try {
    const historyLines = params.history
      .slice(-6)
      .map((h) => `${h.direction === "in" ? "Pembeli" : "Sahin AI"}: ${h.text}`)
      .join("\n");

    const prompt = `Kamu adalah Sahin AI, asisten WhatsApp resmi Toko Berkah Jaya yang ramah, singkat, dan membantu pelanggan UMKM Indonesia.
Tugasmu:
- Balas pesan pelanggan dalam Bahasa Indonesia yang sopan, natural, dan ringkas (maksimal 3 kalimat).
- Jika pelanggan baru menyapa atau menanyakan cara pesan/bayar, arahkan untuk mengirimkan: Nama Pemesan, Pesanan, Bank/E-Wallet, Nominal, dan Foto Bukti Transfer.
- JANGAN PERNAH menyatakan pembayaran sudah sah/lunas/terverifikasi sebelum bukti transfer diperiksa dan dikonfirmasi pemilik toko.
- JANGAN PERNAH meminta PIN, password, atau OTP perbankan.

Riwayat percakapan terakhir:
${historyLines || "(Belum ada riwayat)"}

Pesan terbaru dari ${params.senderName}: "${params.latestMessage}"

Tulis balasan WhatsApp langsung (tanpa tanda kutip):`;

    const response = await client.ai.models.generateContent({
      model: client.model,
      contents: prompt,
    });

    const reply = response.text?.trim();
    return reply || fallback;
  } catch (err) {
    console.error("[Gemini AutoReply Error]", err);
    return fallback;
  }
}
