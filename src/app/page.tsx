"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { GlobalHeader } from "@/components/GlobalHeader";
import { WhatsAppPanel } from "@/components/WhatsAppPanel";
import { SellerDashboard } from "@/components/SellerDashboard";
import { LiveAuthGate } from "@/components/LiveAuthGate";
import {
  ChatMessage,
  LiveChatMessageRecord,
  PresetId,
  SalesRecord,
  VerificationResult,
  WhatsAppStatusResponse,
} from "@/types/sahin";
import {
  getPresetConfig,
  MUTASI_DUMMY,
  runTripleLayerVerification,
  VerificationInput,
} from "@/lib/verification";
import { formatRupiah } from "@/lib/receiptGenerator";

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "sys-1",
    sender: "system",
    text: "🔒 Chat terhubung dengan Sahin AI (+62 851-7539-7197 • Fonnte & Gemini AI • Read-Only SNAP BI)",
    timestamp: "09:00",
  },
  {
    id: "ai-welcome",
    sender: "ai",
    text: "Halo Kak! Selamat datang di Toko Berkah Jaya. Silakan kirimkan bukti transfer beserta nama & pesanan Anda. Sahin AI akan memverifikasi otomatis dalam hitungan detik.",
    timestamp: "09:00",
  },
];

interface LiveTransactionPayload {
  id: string;
  provider: string;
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
}

export default function HomePage() {
  const [waStatus, setWaStatus] = useState<WhatsAppStatusResponse | null>(null);

  // Admin auth state (modal-based, never hides the main layout)
  const [authConfigured, setAuthConfigured] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);

  // Unified Chat & Dashboard state
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [salesRecords, setSalesRecords] = useState<SalesRecord[]>([]);
  const [seenHashes, setSeenHashes] = useState<Record<string, string>>({});
  const [seenRefs, setSeenRefs] = useState<Record<string, string>>({});
  const [activeVerification, setActiveVerification] =
    useState<VerificationResult | null>(null);
  const [pendingApproval, setPendingApproval] =
    useState<VerificationResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [checksUsed, setChecksUsed] = useState(0);
  const [fraudCount, setFraudCount] = useState(0);
  const [fraudAmount, setFraudAmount] = useState(0);
  const [mobileView, setMobileView] = useState<"wa" | "dashboard">("wa");
  const [liveSenders, setLiveSenders] = useState<
    Array<{ senderPhone: string; senderName: string }>
  >([]);

  const ingestedLiveTxIdsRef = useRef<Set<string>>(new Set());
  const ingestedLiveMsgIdsRef = useRef<Set<string>>(new Set());
  const pendingLiveEventIdRef = useRef<string | null>(null);

  // PENDING_RECHECK simulation state
  const [pendingRecheckCountdown, setPendingRecheckCountdown] = useState<
    number | null
  >(null);
  const pendingRecheckInputRef = useRef<{
    input: VerificationInput;
    txId: string;
  } | null>(null);

  const nowTime = () =>
    new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });

  const refreshWaStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/whatsapp/status", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as WhatsAppStatusResponse;
      setWaStatus(data);
    } catch {
      // Ignore transient error
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authConfigured: boolean;
        authenticated: boolean;
      };
      setAuthConfigured(data.authConfigured);
      setIsAuthenticated(data.authenticated);
    } catch {
      // Ignore transient error
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void refreshWaStatus();
      void refreshSession();
    }, 0);
    return () => clearTimeout(t);
  }, [refreshWaStatus, refreshSession]);

  // Poll real WhatsApp events & messages from Fonnte webhook when authenticated
  const pollRealWhatsApp = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await fetch("/api/live-events?mode=live", {
        cache: "no-store",
      });
      if (res.status === 401) {
        setIsAuthenticated(false);
        return;
      }
      if (!res.ok) return;

      const data = (await res.json()) as {
        events?: LiveTransactionPayload[];
        messages?: LiveChatMessageRecord[];
        conversations?: Array<{ senderPhone: string; senderName: string }>;
      };

      if (data.conversations) {
        setLiveSenders(
          data.conversations.map((c) => ({
            senderPhone: c.senderPhone,
            senderName: c.senderName,
          }))
        );
      }

      // 1. Ingest real WhatsApp text/media messages that are NOT already represented by a transaction
      const rawMsgs = data.messages || [];
      const freshMsgs = rawMsgs.filter(
        (m) => !ingestedLiveMsgIdsRef.current.has(m.id)
      );
      if (freshMsgs.length > 0) {
        freshMsgs.forEach((m) => ingestedLiveMsgIdsRef.current.add(m.id));
        setMessages((prev) => [
          ...prev,
          ...freshMsgs.map((m) => ({
            id: `wa-msg-${m.id}`,
            sender: (m.direction === "in" ? "buyer" : "ai") as "buyer" | "ai",
            text:
              m.direction === "in"
                ? `[WA Asli • ${m.senderName} (${m.senderPhone})]\n${m.text}`
                : m.text,
            timestamp: m.timestamp,
          })),
        ]);
      }

      // 2. Ingest real WhatsApp payment verification transactions
      const txs = data.events || [];
      const freshTxs = txs
        .filter((t) => !ingestedLiveTxIdsRef.current.has(t.id))
        .reverse();

      if (freshTxs.length > 0) {
        freshTxs.forEach((tx) => {
          ingestedLiveTxIdsRef.current.add(tx.id);
          const v = tx.verification;

          setChecksUsed((c) => c + 1);
          setActiveVerification(v);

          setMessages((prev) => [
            ...prev,
            {
              id: `wa-tx-buyer-${tx.id}`,
              sender: "buyer",
              text: `[WA Asli • ${tx.senderPhone}] ${tx.caption}`,
              timestamp: v.timestamp.slice(0, 5),
              receiptImage: v.receiptPreviewUrl,
              receiptMeta: {
                bank: v.bank,
                nominal: v.nominalKlaim,
                noReferensi: v.noReferensi,
                namaPemesan: v.namaPemesan,
                jenisPesanan: v.jenisPesanan,
              },
            },
            {
              id: `wa-tx-ai-${tx.id}`,
              sender: "ai",
              text: v.waReply,
              timestamp: v.timestamp.slice(0, 5),
              statusBadge: v.decision,
            },
          ]);

          if (tx.status === "APPROVED_BY_OWNER" || tx.status === "AUTO_APPROVED") {
            setSalesRecords((prev) => [
              {
                id: v.transactionId,
                waktu: v.timestamp,
                namaPemesan: `${tx.senderName} (${tx.senderPhone})`,
                namaPengirim: v.namaPengirim,
                pesanan: v.jenisPesanan,
                nominal: v.nominalKlaim,
                bank: v.bank,
                noReferensi: v.noReferensi,
                status: "SAH",
                catatan: "Transaksi WA Asli (Terverifikasi)",
              },
              ...prev,
            ]);
          } else if (tx.status === "REJECTED_BY_OWNER") {
            setFraudCount((c) => c + 1);
            setFraudAmount((a) => a + v.nominalKlaim);
            setSalesRecords((prev) => [
              {
                id: v.transactionId,
                waktu: v.timestamp,
                namaPemesan: `${tx.senderName} (${tx.senderPhone})`,
                namaPengirim: v.namaPengirim,
                pesanan: v.jenisPesanan,
                nominal: v.nominalKlaim,
                bank: v.bank,
                noReferensi: v.noReferensi,
                status: "DITOLAK",
                catatan: "Ditolak (WA Asli)",
              },
              ...prev,
            ]);
          } else if (tx.status === "HOLD_FOR_HUMAN_APPROVAL") {
            setPendingApproval(v);
            pendingLiveEventIdRef.current = tx.id;
          }
        });
      }
    } catch {
      // Ignore transient polling error
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const t = setTimeout(() => {
      void pollRealWhatsApp();
    }, 0);
    const interval = setInterval(pollRealWhatsApp, 2500);
    return () => {
      clearTimeout(t);
      clearInterval(interval);
    };
  }, [isAuthenticated, pollRealWhatsApp]);

  // Handle 5-second countdown for PENDING_RECHECK (website testing path)
  useEffect(() => {
    if (pendingRecheckCountdown === null) return;

    const timer = setTimeout(() => {
      if (pendingRecheckCountdown > 1) {
        setPendingRecheckCountdown(pendingRecheckCountdown - 1);
        return;
      }

      const pending = pendingRecheckInputRef.current;
      pendingRecheckInputRef.current = null;
      setPendingRecheckCountdown(null);

      if (pending) {
        const recheckResult = runTripleLayerVerification(
          { ...pending.input, simulateBankDelay: false },
          seenHashes,
          seenRefs
        );
        setActiveVerification(recheckResult);

        if (recheckResult.decision === "AUTO_APPROVED") {
          setSeenHashes((prev) => ({
            ...prev,
            [recheckResult.imageHash]: `${recheckResult.transactionId} (${recheckResult.timestamp})`,
          }));
          setSeenRefs((prev) => ({
            ...prev,
            [recheckResult.noReferensi]: `${recheckResult.transactionId} (${recheckResult.timestamp})`,
          }));
          setSalesRecords((prev) =>
            prev.map((r) =>
              r.id === pending.txId
                ? {
                    ...r,
                    status: pending.input.isDP ? "DP MASUK" : "SAH",
                    catatan:
                      recheckResult.layer3.senderMismatchNote ||
                      "Sinkronisasi mutasi bank berhasil",
                  }
                : r
            )
          );
          setMessages((prev) => [
            ...prev,
            {
              id: `ai-recheck-${Date.now()}`,
              sender: "ai",
              text: recheckResult.waReply,
              timestamp: nowTime(),
              statusBadge: "AUTO_APPROVED",
            },
          ]);
        } else {
          setPendingApproval(recheckResult);
          setMessages((prev) => [
            ...prev,
            {
              id: `ai-recheck-hold-${Date.now()}`,
              sender: "ai",
              text: recheckResult.waReply,
              timestamp: nowTime(),
              statusBadge: "HOLD_FOR_HUMAN_APPROVAL",
            },
          ]);
        }
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [pendingRecheckCountdown, seenHashes, seenRefs]);

  // Path A: Website Form Submission (unchanged existing mechanism)
  const processSubmission = (input: VerificationInput) => {
    if (isProcessing) return;
    setIsProcessing(true);
    setChecksUsed((c) => c + 1);

    const buyerMsgId = `buyer-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: buyerMsgId,
        sender: "buyer",
        text: `Halo kak, ini bukti transfer untuk pesanan ${input.jenisPesanan} a.n. ${input.namaPemesan}.`,
        timestamp: nowTime(),
        receiptImage: input.receiptPreviewUrl,
        receiptMeta: {
          bank: input.bank,
          nominal: input.nominalKlaim,
          noReferensi: input.noReferensi || "-",
          namaPemesan: input.namaPemesan,
          jenisPesanan: input.jenisPesanan,
        },
      },
    ]);

    setTimeout(() => {
      const result = runTripleLayerVerification(input, seenHashes, seenRefs);
      setActiveVerification(result);

      if (result.decision === "AUTO_APPROVED") {
        setSeenHashes((prev) => ({
          ...prev,
          [result.imageHash]: `${result.transactionId} (${result.timestamp})`,
        }));
        setSeenRefs((prev) => ({
          ...prev,
          [result.noReferensi]: `${result.transactionId} (${result.timestamp})`,
        }));
        setPendingApproval(null);

        setSalesRecords((prev) => [
          {
            id: result.transactionId,
            waktu: result.timestamp,
            namaPemesan: result.namaPemesan,
            namaPengirim: result.namaPengirim,
            pesanan: result.jenisPesanan,
            nominal: result.nominalKlaim,
            bank: result.bank,
            noReferensi: result.noReferensi,
            status: input.isDP ? "DP MASUK" : "SAH",
            catatan: result.layer3.senderMismatchNote,
          },
          ...prev,
        ]);
      } else if (result.decision === "PENDING_RECHECK") {
        setPendingApproval(null);
        setSalesRecords((prev) => [
          {
            id: result.transactionId,
            waktu: result.timestamp,
            namaPemesan: result.namaPemesan,
            namaPengirim: result.namaPengirim,
            pesanan: result.jenisPesanan,
            nominal: result.nominalKlaim,
            bank: result.bank,
            noReferensi: result.noReferensi,
            status: "PENDING",
            catatan: "Menunggu sinkronisasi mutasi bank",
          },
          ...prev,
        ]);
        pendingRecheckInputRef.current = {
          input,
          txId: result.transactionId,
        };
        setPendingRecheckCountdown(5);
      } else {
        setPendingApproval(result);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: result.waReply,
          timestamp: nowTime(),
          statusBadge: result.decision,
        },
      ]);

      // Kirim notifikasi transaksi & bukti transfer ke WhatsApp pemilik toko via Fonnte (khusus form website, bukan preset demo)
      if (!input.presetId) {
        fetch("/api/whatsapp/notify-owner", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            verification: result,
            isDP: input.isDP,
            simulateBankDelay: input.simulateBankDelay,
          }),
        })
          .then(async (res) => {
            const data = (await res.json()) as {
              ok?: boolean;
              target?: string;
              hasAttachment?: boolean;
              messageId?: string | number;
              process?: string;
              error?: string;
            };
            setMessages((prev) => [
              ...prev,
              {
                id: `wa-notify-${Date.now()}`,
                sender: "system",
                text:
                  res.ok && data.ok
                    ? `📲 Notifikasi transaksi${data.hasAttachment ? " + foto struk" : ""} masuk antrean Fonnte ke +${data.target} (ID: ${data.messageId || "-"}, status: ${data.process || "queued"})`
                    : `⚠️ Gagal kirim notifikasi WA ke pemilik toko: ${data.error || "Unknown error"}`,
                timestamp: nowTime(),
              },
            ]);
          })
          .catch(() => {
            setMessages((prev) => [
              ...prev,
              {
                id: `wa-notify-err-${Date.now()}`,
                sender: "system",
                text: "⚠️ Koneksi gagal saat mengirim notifikasi WA ke pemilik toko.",
                timestamp: nowTime(),
              },
            ]);
          });
      }

      setIsProcessing(false);
    }, 450);
  };

  const handleRunPreset = (presetId: PresetId) => {
    const config = getPresetConfig(presetId);
    processSubmission(config);
  };

  const handleApprovePending = () => {
    if (!pendingApproval) return;
    const approved = pendingApproval;
    const liveEventId = pendingLiveEventIdRef.current;
    pendingLiveEventIdRef.current = null;

    if (liveEventId) {
      fetch("/api/live-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: liveEventId,
          action: "approve",
          mode: "live",
        }),
      }).catch(() => {});
    }

    setSeenHashes((prev) => ({
      ...prev,
      [approved.imageHash]: `${approved.transactionId} (${approved.timestamp})`,
    }));
    setSeenRefs((prev) => ({
      ...prev,
      [approved.noReferensi]: `${approved.transactionId} (${approved.timestamp})`,
    }));

    setSalesRecords((prev) => [
      {
        id: approved.transactionId,
        waktu: approved.timestamp,
        namaPemesan: approved.namaPemesan,
        namaPengirim: approved.namaPengirim,
        pesanan: approved.jenisPesanan,
        nominal: approved.nominalKlaim,
        bank: approved.bank,
        noReferensi: approved.noReferensi,
        status: approved.isDP ? "DP MASUK" : "SAH",
        catatan: liveEventId
          ? "Disetujui manual (WA Asli • HITL)"
          : "Disetujui manual oleh Pemilik Toko (HITL)",
      },
      ...prev,
    ]);

    setMessages((prev) => [
      ...prev,
      {
        id: `ai-hitl-ok-${Date.now()}`,
        sender: "ai",
        text: `✅ Pembayaran ${formatRupiah(
          approved.nominalKlaim
        )} telah diverifikasi & disetujui oleh pemilik toko. Pesanan ${
          approved.jenisPesanan
        } segera diproses. Terima kasih!`,
        timestamp: nowTime(),
        statusBadge: "APPROVED_BY_OWNER",
      },
    ]);

    setPendingApproval(null);
  };

  const handleRejectPending = () => {
    if (!pendingApproval) return;
    const rejected = pendingApproval;
    const liveEventId = pendingLiveEventIdRef.current;
    pendingLiveEventIdRef.current = null;

    if (liveEventId) {
      fetch("/api/live-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: liveEventId,
          action: "reject",
          mode: "live",
        }),
      }).catch(() => {});
    }

    setFraudCount((c) => c + 1);
    setFraudAmount((a) => a + rejected.nominalKlaim);

    setSalesRecords((prev) => [
      {
        id: rejected.transactionId,
        waktu: rejected.timestamp,
        namaPemesan: rejected.namaPemesan,
        namaPengirim: rejected.namaPengirim,
        pesanan: rejected.jenisPesanan,
        nominal: rejected.nominalKlaim,
        bank: rejected.bank,
        noReferensi: rejected.noReferensi,
        status: "DITOLAK",
        catatan: rejected.holdReasons[0] || "Ditolak oleh Pemilik Toko",
      },
      ...prev,
    ]);

    setMessages((prev) => [
      ...prev,
      {
        id: `ai-hitl-no-${Date.now()}`,
        sender: "ai",
        text: `Mohon maaf Kak ${rejected.namaPemesan}, bukti transfer ${formatRupiah(
          rejected.nominalKlaim
        )} belum dapat kami validasi di mutasi rekening toko. Silakan kirimkan bukti transfer asli atau hubungi admin jika ada kendala.`,
        timestamp: nowTime(),
        statusBadge: "REJECTED_BY_OWNER",
      },
    ]);

    setPendingApproval(null);
  };

  // Reset ONLY simulation/testing state — NEVER deletes real WhatsApp customer history in liveDb
  const handleResetSandbox = () => {
    setMessages(INITIAL_MESSAGES);
    setSalesRecords([]);
    setSeenHashes({});
    setSeenRefs({});
    setActiveVerification(null);
    setPendingApproval(null);
    setPendingRecheckCountdown(null);
    pendingRecheckInputRef.current = null;
    pendingLiveEventIdRef.current = null;
    ingestedLiveTxIdsRef.current.clear();
    ingestedLiveMsgIdsRef.current.clear();
    fetch("/api/live-events", { method: "DELETE" }).catch(() => {});
    setChecksUsed(0);
    setFraudCount(0);
    setFraudAmount(0);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setIsAuthenticated(false);
    setLiveSenders([]);
  };

  const handleSendManualWaReply = async (target: string, message: string) => {
    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, message }),
      });
      if (!res.ok) return false;
      void pollRealWhatsApp();
      return true;
    } catch {
      return false;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <GlobalHeader
        onRunPreset={handleRunPreset}
        onResetSandbox={handleResetSandbox}
        isProcessing={isProcessing}
        checksUsed={checksUsed}
        waStatus={waStatus}
        onRefreshStatus={refreshWaStatus}
        isAuthenticated={isAuthenticated}
        onOpenAuthModal={() => setShowAuthModal(true)}
        onLogout={handleLogout}
      />

      {showAuthModal && (
        <LiveAuthGate
          authConfigured={authConfigured}
          onClose={() => setShowAuthModal(false)}
          onLoginSuccess={() => {
            setIsAuthenticated(true);
            setShowAuthModal(false);
            refreshSession();
          }}
        />
      )}

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-4 py-3 sm:py-4">
        {/* Mobile Panel Switcher */}
        <div className="lg:hidden sticky top-2 z-20 mb-3 grid grid-cols-2 gap-2 bg-slate-200/90 backdrop-blur p-1 rounded-xl shadow-xs">
          <button
            type="button"
            onClick={() => setMobileView("wa")}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition touch-manipulation ${
              mobileView === "wa"
                ? "bg-[#075E54] text-white shadow-xs"
                : "text-slate-700"
            }`}
          >
            Simulasi WhatsApp ({messages.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileView("dashboard")}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition touch-manipulation flex items-center justify-center gap-1.5 ${
              mobileView === "dashboard"
                ? "bg-[#162B49] text-white shadow-xs"
                : "text-slate-700"
            }`}
          >
            <span>Dashboard Penjual</span>
            {pendingApproval && (
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Panel: Toko Berkah Jaya WhatsApp Panel (existing form + real WA stream) */}
          <div
            className={`lg:col-span-5 ${
              mobileView === "wa" ? "block" : "hidden lg:block"
            }`}
          >
            <WhatsAppPanel
              messages={messages}
              onSubmitProof={processSubmission}
              isProcessing={isProcessing}
              businessNumber={waStatus?.businessNumber || "6285175397197"}
              liveSenders={isAuthenticated ? liveSenders : []}
              onSendManualWaReply={handleSendManualWaReply}
            />
          </div>

          {/* Right Panel: Seller Dashboard */}
          <div
            className={`lg:col-span-7 ${
              mobileView === "dashboard" ? "block" : "hidden lg:block"
            }`}
          >
            <SellerDashboard
              salesRecords={salesRecords}
              mutasiList={MUTASI_DUMMY}
              activeVerification={activeVerification}
              pendingApproval={pendingApproval}
              pendingRecheckCountdown={pendingRecheckCountdown}
              fraudCount={fraudCount}
              fraudAmount={fraudAmount}
              onApprovePending={handleApprovePending}
              onRejectPending={handleRejectPending}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
