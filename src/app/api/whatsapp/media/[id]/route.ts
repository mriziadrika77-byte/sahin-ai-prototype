import { NextRequest, NextResponse } from "next/server";
import { getVerifiedTempMedia } from "@/lib/tempMedia";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const exp = searchParams.get("exp");
  const sig = searchParams.get("sig");

  const media = getVerifiedTempMedia(id, exp, sig);
  if (!media) {
    return NextResponse.json(
      { error: "Media not found or link expired" },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(media.buffer), {
    status: 200,
    headers: {
      "Content-Type": media.mimeType,
      "Content-Disposition": `inline; filename="${media.fileName}"`,
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
