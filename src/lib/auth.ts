import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const AUTH_COOKIE_NAME = "sahin_dashboard_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days persistent session

function getAuthSecret(): string {
  return (
    process.env.DASHBOARD_AUTH_SECRET?.trim() ||
    process.env.DASHBOARD_ADMIN_PASSWORD?.trim() ||
    "sahin-local-dev-ephemeral-secret"
  );
}

export function isDashboardAuthConfigured(): boolean {
  return Boolean(process.env.DASHBOARD_ADMIN_PASSWORD?.trim());
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = process.env.DASHBOARD_ADMIN_PASSWORD?.trim();
  if (!expected) {
    return false;
  }
  const bufA = Buffer.from(candidate);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function createSessionToken(role = "owner"): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ role, exp })).toString("base64url");
  const sig = createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { exp?: number };
    return typeof decoded.exp === "number" && decoded.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export async function isRequestAuthenticated(): Promise<boolean> {
  if (!isDashboardAuthConfigured()) {
    return false;
  }
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}
