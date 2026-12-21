import { NextResponse } from "next/server";
import { analyzeReceiptWithGemini } from "@/lib/gemini";

export async function POST(req: Request) {
  try {
    if (!process.env.GEMINI_API_KEY?.trim()) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY belum dipasang di Environment Variables." },
        { status: 500 }
      );
    }

    const { imageBase64, mimeType } = (await req.json()) as {
      imageBase64?: string;
      mimeType?: string;
    };
    if (!imageBase64) {
      return NextResponse.json(
        { error: "Gambar tidak ditemukan." },
        { status: 400 }
      );
    }

    const parsed = await analyzeReceiptWithGemini({
      imageBase64,
      mimeType: mimeType || "image/jpeg",
    });

    return NextResponse.json(parsed);
  } catch (err: unknown) {
    console.error("OCR Route Error:", err);
    const message = err instanceof Error ? err.message : "Gagal memproses OCR.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
