import { BankName } from "@/types/sahin";
import { analyzeReceiptWithGemini } from "./gemini";

export interface OcrExtractedReceipt {
  isReceipt: boolean;
  isClear: boolean;
  nominal: number;
  bank: BankName;
  namaPengirim?: string;
  namaPenerima?: string;
  tanggalWaktu?: string;
  noReferensi?: string;
  indikasiManipulasi?: boolean;
  alasan?: string;
  ocrSource: "gemini-vision" | "caption-fallback";
}

export function parseAmountFromText(text: string): number {
  const cleaned = text.replace(/[.,](?=\d{3}\b)/g, "");
  const match = cleaned.match(/\d{4,9}/);
  return match ? parseInt(match[0], 10) : 0;
}

export function parseBankFromText(text: string): BankName {
  const upper = text.toUpperCase();
  if (upper.includes("MANDIRI") || upper.includes("LIVIN")) return "Mandiri";
  if (upper.includes("BRI") || upper.includes("BRIMO")) return "BRI";
  if (upper.includes("SEABANK")) return "SeaBank";
  if (upper.includes("DANA")) return "DANA";
  if (upper.includes("GOPAY")) return "GoPay";
  return "BCA";
}

function normalizeBank(raw: string, fallbackText: string): BankName {
  const upper = raw.toUpperCase();
  if (upper.includes("MANDIRI")) return "Mandiri";
  if (upper.includes("BRI")) return "BRI";
  if (upper.includes("SEABANK")) return "SeaBank";
  if (upper.includes("DANA")) return "DANA";
  if (upper.includes("GOPAY")) return "GoPay";
  if (upper.includes("BCA")) return "BCA";
  return parseBankFromText(fallbackText);
}

export async function extractReceiptWithGemini(params: {
  imageBuffer?: Buffer;
  mimeType?: string;
  fallbackText: string;
}): Promise<OcrExtractedReceipt> {
  const fallbackNominal = parseAmountFromText(params.fallbackText);
  const fallback: OcrExtractedReceipt = {
    isReceipt: true,
    isClear: fallbackNominal > 0,
    nominal: fallbackNominal || 185000,
    bank: parseBankFromText(params.fallbackText),
    ocrSource: "caption-fallback",
  };

  if (!process.env.GEMINI_API_KEY?.trim() || !params.imageBuffer) {
    return fallback;
  }

  try {
    const base64 = params.imageBuffer.toString("base64");
    const analysis = await analyzeReceiptWithGemini({
      imageBase64: base64,
      mimeType: params.mimeType || "image/jpeg",
      caption: params.fallbackText,
    });

    return {
      isReceipt: analysis.isReceipt,
      isClear: analysis.isClear,
      nominal: analysis.nominal > 0 ? analysis.nominal : fallbackNominal,
      bank: normalizeBank(analysis.bank, params.fallbackText),
      namaPengirim: analysis.namaPengirim || undefined,
      namaPenerima: analysis.namaPenerima || undefined,
      tanggalWaktu: analysis.tanggalWaktu || undefined,
      noReferensi: analysis.noReferensi || undefined,
      indikasiManipulasi: analysis.indikasiManipulasi,
      alasan: analysis.alasan || undefined,
      ocrSource: "gemini-vision",
    };
  } catch (err) {
    console.error("[Gemini OCR Fallback]", err);
    return fallback;
  }
}
