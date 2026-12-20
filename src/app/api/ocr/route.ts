import { NextResponse } from "next/server";

export async function POST(req: Request) {
    try {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            return NextResponse.json(
                { error: "GEMINI_API_KEY belum dipasang di Environment Variables." },
                { status: 500 }
            );
        }

        const { imageBase64, mimeType } = await req.json();
        if (!imageBase64) {
            return NextResponse.json(
                { error: "Gambar tidak ditemukan." },
                { status: 400 }
            );
        }

        const prompt = `Kamu adalah sistem OCR verifikasi pembayaran UMKM Indonesia (Sahin AI).
Analisis gambar ini dan kembalikan HANYA JSON valid dengan format persis berikut:
{
  "isReceipt": boolean,
  "bank": "BCA" | "Mandiri" | "BRI" | "BNI" | "SeaBank" | "DANA" | "GoPay" | "Lainnya",
  "nominal": number,
  "namaPengirim": string,
  "noReferensi": string,
  "alasan": string
}

Aturan:
- Jika gambar BUKAN bukti transfer bank/e-wallet/QRIS (misal: foto tabel, selfie, dokumen biasa), set "isReceipt": false dan jelaskan singkat di "alasan".
- "nominal" harus berupa angka murni tanpa titik/koma/Rp (contoh: 185000). Jika tidak terbaca, isi 0.
- Jika nama pengirim atau no referensi tidak terlihat, isi "".`;

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [
                                { text: prompt },
                                {
                                    inline_data: {
                                        mime_type: mimeType || "image/jpeg",
                                        data: imageBase64,
                                    },
                                },
                            ],
                        },
                    ],
                    generationConfig: {
                        responseMimeType: "application/json",
                    },
                }),
            }
        );

        if (!response.ok) {
            const errText = await response.text();
            return NextResponse.json(
                { error: "Gagal menghubungi Gemini API", detail: errText },
                { status: 502 }
            );
        }

        const data = await response.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        const parsed = JSON.parse(rawText);

        return NextResponse.json(parsed);
    } catch (error) {
        return NextResponse.json(
            { error: "Terjadi kesalahan saat memproses OCR.", detail: String(error) },
            { status: 500 }
        );
    }
}