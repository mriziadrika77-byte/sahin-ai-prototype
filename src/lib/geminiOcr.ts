import { BankName } from "@/types/sahin";

export interface OcrExtractedReceipt {
  nominal: number;
  bank: BankName;
  namaPengirim?: string;
  noReferensi?: string;
  ocrSource: "gemini-vision" | "caption-fallback";
}

export function parseAmountFromText(text: string): number {
  const cleaned = text.replace(/[.,](?=\d{3}\b)/g, "");
  const match = cleaned.match(/\d{4,9}/);
  return match ? parseInt(match[0], 10) : 185000;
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

export async function extractReceiptWithGemini(params: {
  imageBuffer?: Buffer;
  mimeType?: string;
  fallbackText: string;
}): Promise<OcrExtractedReceipt> {
  const apiKey = process.env.GEMINI_API_KEY;
  const fallback: OcrExtractedReceipt = {
    nominal: parseAmountFromText(params.fallbackText),
    bank: parseBankFromText(params.fallbackText),
    ocrSource: "caption-fallback",
  };

  if (!apiKey || !params.imageBuffer) {
    return fallback;
  }

  try {
    const base64 = params.imageBuffer.toString("base64");
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Ekstrak data dari struk transfer bank/e-wallet Indonesia ini. Jawab HANYA JSON valid tanpa markdown dengan format: {"nominal": number, "bank": "BCA"|"Mandiri"|"BRI"|"SeaBank"|"DANA"|"GoPay", "namaPengirim": string, "noReferensi": string}. Jika tidak yakin bank, pilih "BCA".`,
                },
                {
                  inlineData: {
                    mimeType: params.mimeType || "image/jpeg",
                    data: base64,
                  },
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.1 },
        }),
      }
    );

    if (!res.ok) return fallback;
    const data = await res.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;

    const parsed = JSON.parse(jsonMatch[0]) as {
      nominal?: number;
      bank?: BankName;
      namaPengirim?: string;
      noReferensi?: string;
    };

    return {
      nominal:
        typeof parsed.nominal === "number" && parsed.nominal > 0
          ? parsed.nominal
          : fallback.nominal,
      bank: parsed.bank || fallback.bank,
      namaPengirim: parsed.namaPengirim,
      noReferensi: parsed.noReferensi,
      ocrSource: "gemini-vision",
    };
  } catch {
    return fallback;
  }
}

