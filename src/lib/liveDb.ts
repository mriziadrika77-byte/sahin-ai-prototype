import fs from "fs";
import path from "path";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { LiveChatMessageRecord, VerificationResult } from "@/types/sahin";

export type LiveTransactionStatus =
  | "AUTO_APPROVED"
  | "PENDING_RECHECK"
  | "HOLD_FOR_HUMAN_APPROVAL"
  | "APPROVED_BY_OWNER"
  | "REJECTED_BY_OWNER";

export type ConversationReplyMode = "auto" | "manual";

export interface LiveTransactionRecord {
  id: string;
  provider: "fonnte" | "meta";
  senderPhone: string;
  senderName: string;
  caption: string;
  verification: VerificationResult;
  status: LiveTransactionStatus;
  createdAt: number;
  updatedAt: number;
}

export interface ConversationMeta {
  senderPhone: string;
  senderName: string;
  replyMode: ConversationReplyMode;
  unreadCount: number;
  lastMessageAt: number;
}

interface LiveDbSchema {
  transactions: LiveTransactionRecord[];
  messages: LiveChatMessageRecord[];
  conversations: Record<string, ConversationMeta>;
  seenHashes: Record<string, string>;
  seenRefs: Record<string, string>;
  processedMessageIds: Record<string, number>;
  lastAutoPromptByPhone: Record<string, number>;
}

const AUTO_PURGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari

const DEFAULT_DB: LiveDbSchema = {
  transactions: [],
  messages: [],
  conversations: {},
  seenHashes: {},
  seenRefs: {},
  processedMessageIds: {},
  lastAutoPromptByPhone: {},
};

const globalForLiveDb = globalThis as unknown as {
  __sahinLiveDbCache?: LiveDbSchema;
  __sahinLiveDbPath?: string;
};

function getEncryptionKey(): Buffer {
  const secret =
    process.env.DASHBOARD_AUTH_SECRET?.trim() ||
    process.env.DASHBOARD_ADMIN_PASSWORD?.trim() ||
    "sahin-local-dev-key";
  return createHash("sha256").update(secret).digest();
}

function encryptPayload(plaintext: string): string {
  const iv = randomBytes(12);
  const key = getEncryptionKey();
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    alg: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: encrypted.toString("base64"),
  });
}

function decryptPayload(raw: string): string {
  const parsed = JSON.parse(raw) as {
    alg?: string;
    iv?: string;
    tag?: string;
    data?: string;
  };
  if (parsed.alg !== "aes-256-gcm" || !parsed.iv || !parsed.tag || !parsed.data) {
    return raw;
  }
  const key = getEncryptionKey();
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(parsed.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.data, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function purgeExpiredRecords(db: LiveDbSchema): LiveDbSchema {
  const cutoff = Date.now() - AUTO_PURGE_MS;
  db.transactions = db.transactions.filter((t) => t.createdAt >= cutoff);
  db.messages = db.messages.filter((m) => m.createdAt >= cutoff);
  for (const [phone, meta] of Object.entries(db.conversations)) {
    if (meta.lastMessageAt < cutoff) {
      delete db.conversations[phone];
    }
  }
  const dedupeCutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [key, ts] of Object.entries(db.processedMessageIds)) {
    if (ts < dedupeCutoff) {
      delete db.processedMessageIds[key];
    }
  }
  return db;
}

function resolveDbPath(): string {
  if (globalForLiveDb.__sahinLiveDbPath) {
    return globalForLiveDb.__sahinLiveDbPath;
  }

  const customPath = process.env.SAHIN_LIVE_DB_PATH?.trim();
  const candidates = [
    customPath || path.join(process.cwd(), ".data", "sahin-live-db.json"),
    path.join("/tmp", "sahin-live-db.json"),
  ];

  for (const candidate of candidates) {
    try {
      const dir = path.dirname(candidate);
      if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
        fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
      }
      if (!fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
        fs.writeFileSync(
          /*turbopackIgnore: true*/ candidate,
          encryptPayload(JSON.stringify(DEFAULT_DB)),
          "utf8"
        );
      } else {
        fs.accessSync(/*turbopackIgnore: true*/ candidate, fs.constants.R_OK | fs.constants.W_OK);
      }
      globalForLiveDb.__sahinLiveDbPath = candidate;
      return candidate;
    } catch {
      // Try next writable location
    }
  }

  return candidates[1];
}

function loadDb(): LiveDbSchema {
  if (globalForLiveDb.__sahinLiveDbCache) {
    return globalForLiveDb.__sahinLiveDbCache;
  }

  const dbPath = resolveDbPath();
  try {
    const rawFile = fs.readFileSync(/*turbopackIgnore: true*/ dbPath, "utf8");
    const jsonText = decryptPayload(rawFile);
    const parsed = JSON.parse(jsonText) as Partial<LiveDbSchema>;
    const normalized = purgeExpiredRecords({
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      conversations: parsed.conversations || {},
      seenHashes: parsed.seenHashes || {},
      seenRefs: parsed.seenRefs || {},
      processedMessageIds: parsed.processedMessageIds || {},
      lastAutoPromptByPhone: parsed.lastAutoPromptByPhone || {},
    });
    globalForLiveDb.__sahinLiveDbCache = normalized;
    return normalized;
  } catch {
    const fresh: LiveDbSchema = {
      transactions: [],
      messages: [],
      conversations: {},
      seenHashes: {},
      seenRefs: {},
      processedMessageIds: {},
      lastAutoPromptByPhone: {},
    };
    globalForLiveDb.__sahinLiveDbCache = fresh;
    return fresh;
  }
}

function saveDb(db: LiveDbSchema): void {
  const purged = purgeExpiredRecords(db);
  globalForLiveDb.__sahinLiveDbCache = purged;
  const dbPath = resolveDbPath();
  const tmpPath = `${dbPath}.tmp`;
  try {
    fs.writeFileSync(
      /*turbopackIgnore: true*/ tmpPath,
      encryptPayload(JSON.stringify(purged)),
      "utf8"
    );
    fs.renameSync(/*turbopackIgnore: true*/ tmpPath, /*turbopackIgnore: true*/ dbPath);
  } catch (err) {
    console.error("[LiveDB] Failed to persist database:", err);
  }
}

export function getLiveDbStats(): {
  ok: boolean;
  path: string;
  transactionCount: number;
  encrypted: boolean;
  autoPurgeDays: number;
} {
  try {
    const db = loadDb();
    return {
      ok: true,
      path: resolveDbPath(),
      transactionCount: db.transactions.length,
      encrypted: true,
      autoPurgeDays: 30,
    };
  } catch {
    return {
      ok: false,
      path: "unavailable",
      transactionCount: 0,
      encrypted: true,
      autoPurgeDays: 30,
    };
  }
}

export function getLiveTransactions(): LiveTransactionRecord[] {
  return loadDb().transactions;
}

export function getLiveMessages(): LiveChatMessageRecord[] {
  return loadDb().messages;
}

export function getConversationsMeta(): ConversationMeta[] {
  const db = loadDb();
  return Object.values(db.conversations).sort(
    (a, b) => b.lastMessageAt - a.lastMessageAt
  );
}

export function getConversationReplyMode(senderPhone: string): ConversationReplyMode {
  const db = loadDb();
  return db.conversations[senderPhone]?.replyMode || "auto";
}

export function setConversationReplyMode(
  senderPhone: string,
  replyMode: ConversationReplyMode
): void {
  const db = loadDb();
  const existing = db.conversations[senderPhone];
  if (existing) {
    existing.replyMode = replyMode;
  } else {
    db.conversations[senderPhone] = {
      senderPhone,
      senderName: `Pelanggan (${senderPhone})`,
      replyMode,
      unreadCount: 0,
      lastMessageAt: Date.now(),
    };
  }
  saveDb(db);
}

export function markConversationRead(senderPhone: string): void {
  const db = loadDb();
  if (db.conversations[senderPhone]) {
    db.conversations[senderPhone].unreadCount = 0;
    saveDb(db);
  }
}

export function getLiveSeenMaps(): {
  seenHashes: Record<string, string>;
  seenRefs: Record<string, string>;
} {
  const db = loadDb();
  return { seenHashes: db.seenHashes, seenRefs: db.seenRefs };
}

export function hasProcessedWebhookMessage(dedupeKey: string): boolean {
  const db = loadDb();
  return Boolean(db.processedMessageIds[dedupeKey]);
}

export function markWebhookMessageProcessed(dedupeKey: string): void {
  const db = loadDb();
  db.processedMessageIds[dedupeKey] = Date.now();
  saveDb(db);
}

export function canSendAutoPrompt(senderPhone: string, cooldownMs = 10000): boolean {
  const db = loadDb();
  const last = db.lastAutoPromptByPhone[senderPhone] || 0;
  return Date.now() - last >= cooldownMs;
}

export function recordAutoPromptSent(senderPhone: string): void {
  const db = loadDb();
  db.lastAutoPromptByPhone[senderPhone] = Date.now();
  saveDb(db);
}

export function addLiveMessage(msg: LiveChatMessageRecord): void {
  const db = loadDb();
  db.messages.push(msg);
  if (db.messages.length > 500) {
    db.messages = db.messages.slice(-500);
  }

  const existing = db.conversations[msg.senderPhone];
  const isIncoming = msg.direction === "in";
  db.conversations[msg.senderPhone] = {
    senderPhone: msg.senderPhone,
    senderName:
      isIncoming && msg.senderName
        ? msg.senderName
        : existing?.senderName || `Pelanggan (${msg.senderPhone})`,
    replyMode: existing?.replyMode || "auto",
    unreadCount: isIncoming
      ? (existing?.unreadCount || 0) + 1
      : existing?.unreadCount || 0,
    lastMessageAt: msg.createdAt,
  };

  saveDb(db);
}

export function addLiveTransaction(tx: LiveTransactionRecord): void {
  const db = loadDb();
  db.transactions.unshift(tx);
  if (db.transactions.length > 200) {
    db.transactions = db.transactions.slice(0, 200);
  }
  if (tx.status === "AUTO_APPROVED" || tx.status === "APPROVED_BY_OWNER") {
    db.seenHashes[tx.verification.imageHash] = `${tx.verification.transactionId} (${tx.verification.timestamp})`;
    db.seenRefs[tx.verification.noReferensi] = `${tx.verification.transactionId} (${tx.verification.timestamp})`;
  }
  saveDb(db);
}

export function resolveLiveTransaction(
  txId: string,
  action: "approve" | "reject"
): LiveTransactionRecord | null {
  const db = loadDb();
  const target = db.transactions.find((t) => t.id === txId);
  if (!target) return null;

  target.status = action === "approve" ? "APPROVED_BY_OWNER" : "REJECTED_BY_OWNER";
  target.updatedAt = Date.now();

  if (action === "approve") {
    db.seenHashes[target.verification.imageHash] = `${target.verification.transactionId} (${target.verification.timestamp})`;
    db.seenRefs[target.verification.noReferensi] = `${target.verification.transactionId} (${target.verification.timestamp})`;
  }
  saveDb(db);
  return target;
}

export function clearLiveDb(): void {
  saveDb({
    transactions: [],
    messages: [],
    conversations: {},
    seenHashes: {},
    seenRefs: {},
    processedMessageIds: {},
    lastAutoPromptByPhone: {},
  });
}
