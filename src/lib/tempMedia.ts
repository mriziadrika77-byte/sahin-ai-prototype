import { createHmac, randomBytes, timingSafeEqual } from "crypto";

interface TempMediaEntry {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  expiresAt: number;
}

const TTL_MS = 5 * 60 * 1000; // 5 menit

const globalForTempMedia = globalThis as unknown as {
  __sahinTempMedia?: Map<string, TempMediaEntry>;
};

function getMediaMap(): Map<string, TempMediaEntry> {
  if (!globalForTempMedia.__sahinTempMedia) {
    globalForTempMedia.__sahinTempMedia = new Map();
  }
  return globalForTempMedia.__sahinTempMedia;
}

function getSigningSecret(): string {
  return (
    process.env.WEBHOOK_SECRET?.trim() ||
    process.env.DASHBOARD_AUTH_SECRET?.trim() ||
    "sahin-temp-media-secret"
  );
}

function purgeExpired(): void {
  const map = getMediaMap();
  const now = Date.now();
  for (const [key, entry] of map.entries()) {
    if (entry.expiresAt < now) {
      map.delete(key);
    }
  }
}

export function createSignedTempMediaUrl(params: {
  baseUrl: string;
  buffer: Buffer;
  mimeType: string;
  fileName: string;
}): string {
  purgeExpired();
  const id = randomBytes(12).toString("hex");
  const expiresAt = Date.now() + TTL_MS;

  getMediaMap().set(id, {
    buffer: params.buffer,
    mimeType: params.mimeType,
    fileName: params.fileName,
    expiresAt,
  });

  const sig = createHmac("sha256", getSigningSecret())
    .update(`${id}:${expiresAt}`)
    .digest("hex");

  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  return `${cleanBase}/api/whatsapp/media/${id}?exp=${expiresAt}&sig=${sig}`;
}

export function getVerifiedTempMedia(
  id: string,
  expStr: string | null,
  sig: string | null
): TempMediaEntry | null {
  purgeExpired();
  if (!id || !expStr || !sig) return null;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return null;

  const expectedSig = createHmac("sha256", getSigningSecret())
    .update(`${id}:${exp}`)
    .digest("hex");

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  return getMediaMap().get(id) || null;
}
