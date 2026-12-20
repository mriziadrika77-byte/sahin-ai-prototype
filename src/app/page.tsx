"use client";

import React, { useEffect, useRef, useState } from "react";
import { GlobalHeader } from "@/components/GlobalHeader";
import { WhatsAppPanel } from "@/components/WhatsAppPanel";
import { SellerDashboard } from "@/components/SellerDashboard";
import {
  ChatMessage,
  PresetId,
  SalesRecord,
  VerificationResult,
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
    text: "🔒 Chat terhubung dengan Sahin AI (Akses Read-Only SNAP BI • Tanpa PIN/OTP)",
    timestamp: "09:00",
  },
  {
    id: "ai-welcome",
    sender: "ai",
    text: "Halo Kak! Selamat datang di Toko Berkah Jaya. Silakan kirimkan bukti transfer beserta nama & pesanan Anda. Sahin AI akan memverifikasi otomatis dalam hitungan detik.",
    timestamp: "09:00",
  },
];

export default function HomePage() {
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
  const ingestedLiveIdsRef = useRef<Set<string>>(new Set());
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

  // Poll /api/live-events every 2.5s so real incoming WhatsApp messages appear live
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/live-events", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          events?: Array<{
            id: string;
            provider: string;
            senderPhone: string;
            senderName: string;
            caption: string;
            verification: VerificationResult;
            status: string;
          }>;
        };
        const events = data.events || [];
        const fresh = events
          .filter((e) => !ingestedLiveIdsRef.current.has(e.id))
          .reverse();

        if (fresh.length === 0) return;

        fresh.forEach((evt) => {
          ingestedLiveIdsRef.current.add(evt.id);
          const v = evt.verification;

          setChecksUsed((c) => c + 1);
          setActiveVerification(v);

          setMessages((prev) => [
            ...prev,
            {
              id: `live-buyer-${evt.id}`,
              sender: "buyer",
              text: `[LIVE WA • ${evt.provider.toUpperCase()}] ${evt.caption}`,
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
              id: `live-ai-${evt.id}`,
              sender: "ai",
              text: v.waReply,
              timestamp: v.timestamp.slice(0, 5),
              statusBadge: v.decision,
            },
          ]);

          if (v.decision === "AUTO_APPROVED") {
            setSeenHashes((prev) => ({
              ...prev,
              [v.imageHash]: `${v.transactionId} (${v.timestamp})`,
            }));
            setSeenRefs((prev) => ({
              ...prev,
              [v.noReferensi]: `${v.transactionId} (${v.timestamp})`,
            }));
            setPendingApproval(null);
            pendingLiveEventIdRef.current = null;
            setSalesRecords((prev) => [
              {
                id: v.transactionId,
                waktu: v.timestamp,
                namaPemesan: v.namaPemesan,
                namaPengirim: v.namaPengirim,
                pesanan: v.jenisPesanan,
                nominal: v.nominalKlaim,
                bank: v.bank,
                noReferensi: v.noReferensi,
                status: "SAH",
                catatan: `Live WA (${evt.provider.toUpperCase()})`,
              },
              ...prev,
            ]);
          } else if (v.decision === "HOLD_FOR_HUMAN_APPROVAL") {
            setPendingApproval(v);
            pendingLiveEventIdRef.current = evt.id;
          }
        });
      } catch {
        // Ignore transient network errors during polling
      }
    };

    const interval = setInterval(poll, 2500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // Handle 5-second countdown for PENDING_RECHECK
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

    // Brief realistic verification delay (450ms)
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
        // HOLD_FOR_HUMAN_APPROVAL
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
        body: JSON.stringify({ eventId: liveEventId, action: "approve" }),
      }).catch(() => {});
    }

    // Record hash & ref so future reuse is caught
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
        catatan: "Disetujui manual oleh Pemilik Toko (HITL)",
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
        body: JSON.stringify({ eventId: liveEventId, action: "reject" }),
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
    ingestedLiveIdsRef.current.clear();
    fetch("/api/live-events", { method: "DELETE" }).catch(() => {});
    setChecksUsed(0);
    setFraudCount(0);
    setFraudAmount(0);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <GlobalHeader
        onRunPreset={handleRunPreset}
        onResetSandbox={handleResetSandbox}
        isProcessing={isProcessing}
        checksUsed={checksUsed}
      />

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
          {/* Left Panel: WhatsApp Business Simulator */}
          <div
            className={`lg:col-span-5 ${
              mobileView === "wa" ? "block" : "hidden lg:block"
            }`}
          >
            <WhatsAppPanel
              messages={messages}
              onSubmitProof={processSubmission}
              isProcessing={isProcessing}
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
