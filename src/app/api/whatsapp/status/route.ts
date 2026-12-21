import { NextRequest, NextResponse } from "next/server";
import { getFonnteConfig, getFonnteConnectionStatus } from "@/lib/fonnte";
import { checkGeminiConnection } from "@/lib/gemini";
import { getLiveDbStats } from "@/lib/liveDb";
import { AppMode, WhatsAppStatusResponse } from "@/types/sahin";

export async function GET(req: NextRequest) {
  void req.url;
  const mode: AppMode =
    process.env.WHATSAPP_MODE?.trim().toLowerCase() === "live" ? "live" : "demo";
  const { businessNumber } = getFonnteConfig();

  const [fonnteStatus, geminiStatus] = await Promise.all([
    getFonnteConnectionStatus(),
    checkGeminiConnection(),
  ]);
  const dbStats = getLiveDbStats();
  const appBaseUrl = process.env.APP_BASE_URL?.trim() || "";
  const webhookActive =
    Boolean(process.env.WEBHOOK_SECRET?.trim()) &&
    appBaseUrl.startsWith("https://");

  const payload: WhatsAppStatusResponse & {
    dbOk: boolean;
    encrypted: boolean;
    autoPurgeDays: number;
  } = {
    mode,
    businessNumber,
    status: fonnteStatus.status,
    detail: fonnteStatus.detail,
    deviceName: fonnteStatus.deviceName,
    devicePhone: fonnteStatus.devicePhone,
    quota: fonnteStatus.quota,
    geminiStatus: geminiStatus.status,
    geminiDetail: geminiStatus.detail,
    geminiModel: geminiStatus.model,
    webhookActive,
    checkedAt: new Date().toISOString(),
    dbOk: dbStats.ok,
    encrypted: dbStats.encrypted,
    autoPurgeDays: dbStats.autoPurgeDays,
  };

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
