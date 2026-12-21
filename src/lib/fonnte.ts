import { WhatsAppConnectionStatus } from "@/types/sahin";

const DEFAULT_FONNTE_URL = "https://api.fonnte.com";
const DEFAULT_BUSINESS_NUMBER = "6285175397197";
const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
]);

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

export function getFonnteConfig() {
  const token =
    process.env.FONNTE_API_TOKEN?.trim() ||
    process.env.FONNTE_TOKEN?.trim() ||
    "";
  const apiUrl = (process.env.FONNTE_API_URL?.trim() || DEFAULT_FONNTE_URL).replace(
    /\/+$/,
    ""
  );
  const businessNumber = normalizePhoneDigits(
    process.env.WHATSAPP_BUSINESS_NUMBER?.trim() || DEFAULT_BUSINESS_NUMBER
  );

  return { token, apiUrl, businessNumber };
}

export interface FonnteDeviceStatusResult {
  status: WhatsAppConnectionStatus;
  detail: string;
  deviceName?: string;
  devicePhone?: string;
  quota?: string | number;
}

export async function getFonnteConnectionStatus(): Promise<FonnteDeviceStatusResult> {
  const { token, apiUrl } = getFonnteConfig();

  if (!token) {
    return {
      status: "Configuration Required",
      detail: "FONNTE_API_TOKEN belum dikonfigurasi di environment backend.",
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(`${apiUrl}/device`, {
      method: "POST",
      headers: {
        Authorization: token,
      },
      signal: controller.signal,
      cache: "no-store",
    });

    clearTimeout(timer);

    if (!res.ok) {
      return {
        status: "Connection Error",
        detail: `Fonnte API merespons HTTP ${res.status}. Periksa validitas token device.`,
      };
    }

    const data = (await res.json()) as {
      status?: boolean;
      device?: string;
      name?: string;
      device_status?: string;
      quota?: string | number;
      reason?: string;
    };

    if (data.status === false) {
      return {
        status: "Connection Error",
        detail: data.reason || "Token Fonnte tidak valid atau device tidak ditemukan.",
      };
    }

    const deviceStatus = String(data.device_status || "").toLowerCase();
    if (deviceStatus === "connect" || deviceStatus === "connected") {
      return {
        status: "Connected",
        detail: `Terhubung ke WhatsApp Business (${data.device || "Fonnte Device"}).`,
        deviceName: data.name,
        devicePhone: data.device,
        quota: data.quota,
      };
    }

    if (deviceStatus === "disconnect" || deviceStatus === "disconnected") {
      return {
        status: "Disconnected",
        detail: "Device Fonnte terputus. Silakan scan ulang QR WhatsApp di dashboard Fonnte.",
        deviceName: data.name,
        devicePhone: data.device,
      };
    }

    return {
      status: "Disconnected",
      detail: `Status device Fonnte: ${data.device_status || "tidak diketahui"}.`,
      deviceName: data.name,
      devicePhone: data.device,
    };
  } catch (err) {
    return {
      status: "Connection Error",
      detail:
        err instanceof Error
          ? `Gagal menghubungi server Fonnte: ${err.message}`
          : "Gagal menghubungi server Fonnte.",
    };
  }
}

export async function sendFonnteMessage(params: {
  target: string;
  message: string;
  url?: string;
  fileBuffer?: Buffer;
  fileName?: string;
  fileMimeType?: string;
  overrideToken?: string;
}): Promise<{
  ok: boolean;
  simulated?: boolean;
  error?: string;
  detail?: unknown;
  messageId?: string | number;
  process?: string;
}> {
  const { token: defaultToken, apiUrl } = getFonnteConfig();
  const token = params.overrideToken?.trim() || defaultToken;
  const normalizedTarget = normalizePhoneDigits(params.target);

  if (!token) {
    return {
      ok: false,
      simulated: true,
      error: "FONNTE_API_TOKEN belum dikonfigurasi.",
    };
  }

  try {
    let requestBody: BodyInit;

    if (params.fileBuffer && params.fileMimeType) {
      const formData = new FormData();
      formData.append("target", normalizedTarget);
      formData.append("message", params.message);
      formData.append("countryCode", "62");
      const uint8 = new Uint8Array(params.fileBuffer);
      const blob = new Blob([uint8], { type: params.fileMimeType });
      formData.append("file", blob, params.fileName || "bukti-transfer.jpg");
      requestBody = formData;
    } else {
      const formData = new URLSearchParams();
      formData.append("target", normalizedTarget);
      formData.append("message", params.message);
      formData.append("countryCode", "62");
      if (params.url) {
        formData.append("url", params.url);
        if (params.fileName) {
          formData.append("filename", params.fileName);
        }
      }
      requestBody = formData;
    }

    const res = await fetch(`${apiUrl}/send`, {
      method: "POST",
      headers: {
        Authorization: token,
      },
      body: requestBody,
    });

    const text = await res.text();
    let parsed: {
      status?: boolean;
      reason?: string;
      detail?: string;
      id?: Array<string | number>;
      process?: string;
    } | null = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }

    if (!res.ok || !parsed || parsed.status !== true) {
      return {
        ok: false,
        error: parsed?.reason || parsed?.detail || text || `HTTP ${res.status}`,
        detail: parsed || text,
      };
    }

    return {
      ok: true,
      detail: parsed,
      messageId: Array.isArray(parsed.id) ? parsed.id[0] : undefined,
      process: parsed.process,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unknown Fonnte send error",
    };
  }
}

export async function downloadFonnteMedia(mediaUrl: string): Promise<
  | { ok: true; buffer: Buffer; mimeType: string; size: number }
  | { ok: false; reason: string }
> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(mediaUrl);
  } catch {
    return { ok: false, reason: "URL media tidak valid." };
  }

  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    return { ok: false, reason: "Protokol URL media tidak diizinkan." };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const res = await fetch(parsedUrl.toString(), { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      return { ok: false, reason: `Gagal mengunduh media (HTTP ${res.status}).` };
    }

    const contentLength = Number(res.headers.get("content-length") || "0");
    if (contentLength > MAX_MEDIA_BYTES) {
      return {
        ok: false,
        reason: "Ukuran file bukti transfer melebihi batas maksimal 10 MB.",
      };
    }

    const rawMime = (res.headers.get("content-type") || "image/jpeg")
      .split(";")[0]
      .trim()
      .toLowerCase();

    if (!ALLOWED_MIME_TYPES.has(rawMime)) {
      return {
        ok: false,
        reason: `Tipe file (${rawMime}) tidak didukung. Kirimkan foto JPG/PNG/WebP atau PDF.`,
      };
    }

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_MEDIA_BYTES) {
      return {
        ok: false,
        reason: "Ukuran file bukti transfer melebihi batas maksimal 10 MB.",
      };
    }

    return {
      ok: true,
      buffer: Buffer.from(arrayBuffer),
      mimeType: rawMime === "image/jpg" ? "image/jpeg" : rawMime,
      size: arrayBuffer.byteLength,
    };
  } catch (err) {
    return {
      ok: false,
      reason:
        err instanceof Error
          ? `Gagal mengunduh media: ${err.message}`
          : "Gagal mengunduh media.",
    };
  }
}
