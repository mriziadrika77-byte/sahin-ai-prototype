export type BankName = "BCA" | "Mandiri" | "BRI" | "SeaBank" | "DANA" | "GoPay";

export interface MutasiEntry {
  id: string;
  bank: BankName;
  tanggal: string;
  waktu: string;
  namaPengirim: string;
  nominal: number;
  noReferensi: string;
  keterangan: string;
  tipe: "KREDIT";
}

export type DecisionStatus =
  | "AUTO_APPROVED"
  | "PENDING_RECHECK"
  | "HOLD_FOR_HUMAN_APPROVAL";

export type SalesStatus = "SAH" | "PENDING" | "DITOLAK" | "DP MASUK";

export interface Layer1Result {
  passed: boolean;
  isDuplicate: boolean;
  imageHash: string;
  matchedPriorRef?: string;
  detail: string;
}

export interface Layer2Result {
  passed: boolean;
  riskScore: number; // 0 - 100
  elaStatus: "BERSIH" | "ANOMALI_RINGAN" | "TERINDIKASI_EDIT";
  tamperedRegions: string[];
  fontConsistency: string;
  detail: string;
}

export interface Layer3Result {
  passed: boolean;
  matchStatus: "COCOK" | "SELISIH_TIPIS" | "TIDAK_COCOK" | "BANK_DELAY";
  matchedMutasi?: MutasiEntry;
  senderMismatchNote?: string;
  detail: string;
}

export interface VerificationResult {
  transactionId: string;
  timestamp: string;
  namaPemesan: string;
  namaPengirim: string;
  jenisPesanan: string;
  nominalKlaim: number;
  bank: BankName;
  noReferensi: string;
  imageHash: string;
  receiptPreviewUrl: string;
  isPresetFraudEla?: boolean;
  layer1: Layer1Result;
  layer2: Layer2Result;
  layer3: Layer3Result;
  decision: DecisionStatus;
  holdReasons: string[];
  waReply: string;
  isDP?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: "buyer" | "ai" | "system";
  text: string;
  timestamp: string;
  receiptImage?: string;
  receiptMeta?: {
    bank: string;
    nominal: number;
    noReferensi: string;
    namaPemesan: string;
    jenisPesanan: string;
  };
  statusBadge?: "AUTO_APPROVED" | "PENDING_RECHECK" | "HOLD_FOR_HUMAN_APPROVAL" | "APPROVED_BY_OWNER" | "REJECTED_BY_OWNER";
}

export interface SalesRecord {
  id: string;
  waktu: string;
  namaPemesan: string;
  namaPengirim: string;
  pesanan: string;
  nominal: number;
  bank: BankName;
  noReferensi: string;
  status: SalesStatus;
  catatan?: string;
}

export type PresetId = "preset-1" | "preset-2" | "preset-3" | "preset-4";

export type AppMode = "demo" | "live";

export type WhatsAppConnectionStatus =
  | "Connected"
  | "Disconnected"
  | "Configuration Required"
  | "Connection Error";

export interface WhatsAppStatusResponse {
  mode: AppMode;
  businessNumber: string;
  status: WhatsAppConnectionStatus;
  detail: string;
  deviceName?: string;
  devicePhone?: string;
  quota?: string | number;
  geminiStatus?: "Gemini Connected" | "Gemini Error" | "Configuration Required";
  geminiDetail?: string;
  geminiModel?: string;
  webhookActive?: boolean;
  checkedAt: string;
}

export interface LiveChatMessageRecord {
  id: string;
  senderPhone: string;
  senderName: string;
  direction: "in" | "out";
  text: string;
  mediaUrl?: string;
  timestamp: string;
  createdAt: number;
  messageId?: string;
}

