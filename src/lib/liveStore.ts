import { VerificationResult } from "@/types/sahin";

export type WhatsAppProvider = "meta" | "fonnte";

export interface LiveWhatsAppEvent {
  id: string;
  provider: WhatsAppProvider;
  senderPhone: string;
  senderName: string;
  caption: string;
  verification: VerificationResult;
  status:
    | "AUTO_APPROVED"
    | "PENDING_RECHECK"
    | "HOLD_FOR_HUMAN_APPROVAL"
    | "APPROVED_BY_OWNER"
    | "REJECTED_BY_OWNER";
  createdAt: number;
}

interface LiveStoreState {
  events: LiveWhatsAppEvent[];
  seenHashes: Record<string, string>;
  seenRefs: Record<string, string>;
}

const globalForStore = globalThis as unknown as {
  __sahinLiveStore?: LiveStoreState;
};

function getStore(): LiveStoreState {
  if (!globalForStore.__sahinLiveStore) {
    globalForStore.__sahinLiveStore = {
      events: [],
      seenHashes: {},
      seenRefs: {},
    };
  }
  return globalForStore.__sahinLiveStore;
}

export function getLiveEvents(): LiveWhatsAppEvent[] {
  return getStore().events;
}

export function getWebhookSeenMaps() {
  const store = getStore();
  return { seenHashes: store.seenHashes, seenRefs: store.seenRefs };
}

export function addLiveEvent(event: LiveWhatsAppEvent): void {
  const store = getStore();
  store.events.unshift(event);
  if (store.events.length > 50) {
    store.events = store.events.slice(0, 50);
  }
  if (event.status === "AUTO_APPROVED") {
    store.seenHashes[event.verification.imageHash] = `${event.verification.transactionId} (${event.verification.timestamp})`;
    store.seenRefs[event.verification.noReferensi] = `${event.verification.transactionId} (${event.verification.timestamp})`;
  }
}

export function resolveLiveEvent(
  eventId: string,
  action: "approve" | "reject"
): LiveWhatsAppEvent | null {
  const store = getStore();
  const target = store.events.find((e) => e.id === eventId);
  if (!target) return null;

  target.status = action === "approve" ? "APPROVED_BY_OWNER" : "REJECTED_BY_OWNER";
  if (action === "approve") {
    store.seenHashes[target.verification.imageHash] = `${target.verification.transactionId} (${target.verification.timestamp})`;
    store.seenRefs[target.verification.noReferensi] = `${target.verification.transactionId} (${target.verification.timestamp})`;
  }
  return target;
}

export function clearLiveEvents(): void {
  const store = getStore();
  store.events = [];
  store.seenHashes = {};
  store.seenRefs = {};
}

