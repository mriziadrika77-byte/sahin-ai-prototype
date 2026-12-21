"use client";

import React, { useRef, useState } from "react";
import {
  CheckCheck,
  ImagePlus,
  Send,
  Store,
  Bot,
  Clock,
  FileCheck2,
  Loader2,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { BankName, ChatMessage } from "@/types/sahin";
import { computeSimpleHash, VerificationInput } from "@/lib/verification";
import { formatRupiah, generateReceiptSvgDataUrl } from "@/lib/receiptGenerator";

interface WhatsAppPanelProps {
  messages: ChatMessage[];
  onSubmitProof: (input: VerificationInput) => void;
  isProcessing: boolean;
  businessNumber?: string;
  liveSenders?: Array<{ senderPhone: string; senderName: string }>;
  onSendManualWaReply?: (target: string, message: string) => Promise<boolean>;
}

interface OcrNotice {
  type: "success" | "warning" | "error";
  message: string;
}

const BANKS: BankName[] = ["BCA", "Mandiri", "BRI", "SeaBank", "DANA", "GoPay"];

export function WhatsAppPanel({
  messages,
  onSubmitProof,
  isProcessing,
  businessNumber = "6285175397197",
  liveSenders = [],
  onSendManualWaReply,
}: WhatsAppPanelProps) {
  const [manualTarget, setManualTarget] = useState("");
  const [manualText, setManualText] = useState("");
  const [isSendingManual, setIsSendingManual] = useState(false);
  const [namaPemesan, setNamaPemesan] = useState("Dewi Lestari");
  const [jenisPesanan, setJenisPesanan] = useState("1x Paket Snack Box");
  const [nominalText, setNominalText] = useState("125000");
  const [bank, setBank] = useState<BankName>("BRI");
  const [simulateDelay, setSimulateDelay] = useState(false);
  const [isDP, setIsDP] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [uploadedHash, setUploadedHash] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [ocrNoReferensi, setOcrNoReferensi] = useState<string | null>(null);
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [ocrNotice, setOcrNotice] = useState<OcrNotice | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    setOcrNotice(null);
    setOcrNoReferensi(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setUploadedPreview(dataUrl);
      setUploadedHash(
        computeSimpleHash(`${file.name}:${file.size}:${dataUrl.slice(0, 128)}`)
      );

      const imageBase64 = dataUrl.split(",")[1];
      if (!imageBase64) return;

      setIsScanningOcr(true);
      try {
        const res = await fetch("/api/ocr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64,
            mimeType: file.type || "image/jpeg",
          }),
        });

        const data = await res.json();

        if (!res.ok) {
          setOcrNotice({
            type: "error",
            message: data.error || "Gagal memindai struk dengan Gemini OCR.",
          });
          return;
        }

        if (data.isReceipt === false) {
          setOcrNotice({
            type: "warning",
            message: `Bukan bukti transfer: ${data.alasan || "Gambar tidak dikenali sebagai struk pembayaran."
              }`,
          });
          setUploadedPreview(null);
          setUploadedHash(null);
          setUploadedFileName(null);
          if (fileInputRef.current) fileInputRef.current.value = "";
          return;
        }

        if (typeof data.nominal === "number" && data.nominal > 0) {
          setNominalText(String(Math.round(data.nominal)));
        }
        if (data.bank && BANKS.includes(data.bank as BankName)) {
          setBank(data.bank as BankName);
        }
        if (typeof data.namaPengirim === "string" && data.namaPengirim.trim()) {
          setNamaPemesan(data.namaPengirim.trim());
        }
        if (typeof data.noReferensi === "string" && data.noReferensi.trim()) {
          setOcrNoReferensi(data.noReferensi.trim());
        }

        const nominalLabel =
          typeof data.nominal === "number" && data.nominal > 0
            ? formatRupiah(Math.round(data.nominal))
            : "Nominal tidak terbaca";
        const bankLabel = data.bank || "Bank tidak terdeteksi";

        setOcrNotice({
          type: "success",
          message: `OCR Gemini terbaca: ${nominalLabel} (${bankLabel})${data.namaPengirim ? ` • a.n. ${data.namaPengirim}` : ""
            }`,
        });
      } catch {
        setOcrNotice({
          type: "error",
          message: "Koneksi ke layanan OCR gagal. Data bisa tetap diisi manual.",
        });
      } finally {
        setIsScanningOcr(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nominal = parseInt(nominalText.replace(/\D/g, ""), 10) || 0;
    if (!namaPemesan.trim() || !jenisPesanan.trim() || nominal <= 0) return;

    const noReferensi =
      ocrNoReferensi ||
      `${bank.slice(0, 3).toUpperCase()}-20261220-${String(nominal).padStart(
        5,
        "0"
      )}`;

    const preview =
      uploadedPreview ||
      generateReceiptSvgDataUrl({
        bank,
        nominal,
        namaPengirim: namaPemesan,
        noReferensi,
        waktu:
          new Date().toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }) + " WIB",
      });

    const hash =
      uploadedHash ||
      computeSimpleHash(`${bank}-${nominal}-${namaPemesan}-${Date.now()}`);

    onSubmitProof({
      namaPemesan: namaPemesan.trim(),
      namaPengirim: namaPemesan.trim(),
      jenisPesanan: jenisPesanan.trim(),
      nominalKlaim: nominal,
      bank,
      noReferensi,
      imageHash: hash,
      receiptPreviewUrl: preview,
      simulateBankDelay: simulateDelay,
      isDP,
    });

    // Reset uploaded file & OCR state after submit
    setUploadedPreview(null);
    setUploadedHash(null);
    setUploadedFileName(null);
    setOcrNoReferensi(null);
    setOcrNotice(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <section className="flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden h-[560px] lg:h-[calc(100vh-148px)] lg:min-h-[640px]">
      {/* WhatsApp Business Header */}
      <div className="bg-[#075E54] text-white px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-teal-600/80 border border-teal-300/40 flex items-center justify-center">
            <Store className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold">Toko Berkah Jaya</h2>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-400/20 text-emerald-100 font-medium">
                +{businessNumber} • Fonnte • Gemini
              </span>
            </div>
            <p className="text-[11px] text-emerald-100/90">
              {isProcessing
                ? "Sahin AI sedang memverifikasi..."
                : isScanningOcr
                  ? "Membaca struk dengan Gemini OCR..."
                  : "Online • Balas otomatis 24/7"}
            </p>
          </div>
        </div>
        <span className="text-[11px] px-2 py-1 rounded-md bg-black/20 text-emerald-50 font-medium">
          Panel Pembeli
        </span>
      </div>

      {/* Chat Room */}
      <div
        className="flex-1 overflow-y-auto p-4 space-y-3"
        style={{
          backgroundColor: "#ECE5DD",
          backgroundImage:
            "radial-gradient(rgba(15, 118, 110, 0.06) 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      >
        {messages.map((msg) => {
          if (msg.sender === "system") {
            return (
              <div key={msg.id} className="flex justify-center">
                <span className="px-3 py-1 rounded-lg bg-[#E1F3FB] text-slate-700 text-[11px] font-medium shadow-xs border border-sky-200/70 text-center">
                  {msg.text}
                </span>
              </div>
            );
          }

          const isBuyer = msg.sender === "buyer";
          return (
            <div
              key={msg.id}
              className={`flex ${isBuyer ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-3 py-2 shadow-xs text-xs leading-relaxed ${isBuyer
                    ? "bg-[#DCF8C6] text-slate-800 rounded-tr-none"
                    : "bg-white text-slate-800 rounded-tl-none border border-slate-200/70"
                  }`}
              >
                {!isBuyer && (
                  <div className="flex items-center gap-1 text-[10px] font-bold text-[#0F766E] mb-1">
                    <Bot className="w-3 h-3" />
                    <span>Sahin AI Agent</span>
                  </div>
                )}

                {msg.receiptImage && (
                  <div className="mb-2 rounded-lg overflow-hidden border border-slate-300/60 bg-white">
                    <img
                      src={msg.receiptImage}
                      alt="Bukti Transfer"
                      className="w-48 h-auto object-contain mx-auto"
                    />
                  </div>
                )}

                {msg.receiptMeta && (
                  <div className="mb-1.5 p-2 rounded-lg bg-emerald-900/5 border border-emerald-900/10 text-[11px] space-y-0.5">
                    <div className="font-semibold text-slate-800">
                      {msg.receiptMeta.namaPemesan} — {msg.receiptMeta.jenisPesanan}
                    </div>
                    <div className="text-slate-600">
                      Klaim: <strong>{formatRupiah(msg.receiptMeta.nominal)}</strong> via{" "}
                      {msg.receiptMeta.bank} ({msg.receiptMeta.noReferensi})
                    </div>
                  </div>
                )}

                <p className="whitespace-pre-line">{msg.text}</p>

                <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500">
                  <span>{msg.timestamp}</span>
                  {isBuyer && <CheckCheck className="w-3.5 h-3.5 text-sky-500" />}
                </div>
              </div>
            </div>
          );
        })}

        {isProcessing && (
          <div className="flex justify-start">
            <div className="bg-white rounded-xl rounded-tl-none px-3 py-2 shadow-xs border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-[#0F766E] animate-spin" />
              <span>Sahin AI memeriksa Lapis 1, 2, dan 3...</span>
            </div>
          </div>
        )}
      </div>

      {/* Quick Manual Reply Bar (only visible when authenticated & real WA customers exist) */}
      {liveSenders.length > 0 && onSendManualWaReply && (
        <div className="px-3 py-2 bg-emerald-50 border-t border-emerald-200 flex items-center gap-1.5 shrink-0">
          <select
            value={manualTarget || liveSenders[0].senderPhone}
            onChange={(e) => setManualTarget(e.target.value)}
            className="px-2 py-1 text-[11px] border border-emerald-300 rounded-md bg-white text-slate-700 max-w-[130px]"
          >
            {liveSenders.map((s) => (
              <option key={s.senderPhone} value={s.senderPhone}>
                {s.senderName} ({s.senderPhone.slice(-4)})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            placeholder="Balas WA asli pelanggan..."
            className="flex-1 px-2 py-1 text-[11px] border border-emerald-300 rounded-md bg-white focus:outline-none"
          />
          <button
            type="button"
            disabled={isSendingManual || !manualText.trim()}
            onClick={async () => {
              const target = manualTarget || liveSenders[0].senderPhone;
              if (!target || !manualText.trim()) return;
              setIsSendingManual(true);
              const ok = await onSendManualWaReply(target, manualText.trim());
              if (ok) setManualText("");
              setIsSendingManual(false);
            }}
            className="px-2.5 py-1 rounded-md bg-[#075E54] hover:bg-[#064e46] disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
          >
            {isSendingManual ? "..." : "Balas WA"}
          </button>
        </div>
      )}

      {/* Buyer Input Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-[#F0F2F5] border-t border-slate-200 p-3 space-y-2.5 shrink-0"
      >
        {ocrNotice && (
          <div
            className={`flex items-start gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${ocrNotice.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : ocrNotice.type === "warning"
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-rose-50 text-rose-800 border-rose-200"
              }`}
          >
            {ocrNotice.type === "success" ? (
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            )}
            <span>{ocrNotice.message}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
              Nama Pemesan
            </label>
            <input
              type="text"
              value={namaPemesan}
              onChange={(e) => setNamaPemesan(e.target.value)}
              placeholder="Contoh: Dewi Lestari"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              required
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
              Jenis Pesanan
            </label>
            <input
              type="text"
              value={jenisPesanan}
              onChange={(e) => setJenisPesanan(e.target.value)}
              placeholder="Contoh: 2x Hampers"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-12 gap-2 items-end">
          <div className="col-span-5">
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
              Nominal Klaim (Rp)
            </label>
            <input
              type="number"
              min={1000}
              step={500}
              value={nominalText}
              onChange={(e) => setNominalText(e.target.value)}
              placeholder="125000"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
              required
            />
          </div>
          <div className="col-span-3">
            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
              Bank / E-Wallet
            </label>
            <select
              value={bank}
              onChange={(e) => setBank(e.target.value as BankName)}
              className="w-full px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
            >
              {BANKS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              disabled={isScanningOcr}
              className="hidden"
              id="receipt-upload"
            />
            <label
              htmlFor="receipt-upload"
              className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-xs font-medium text-slate-700 truncate ${isScanningOcr ? "opacity-60 cursor-wait" : "cursor-pointer"
                }`}
              title="Upload gambar bukti transfer untuk auto-OCR Gemini"
            >
              {isScanningOcr ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-[#0F766E] animate-spin shrink-0" />
                  <span>Membaca OCR...</span>
                </>
              ) : uploadedFileName ? (
                <>
                  <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">{uploadedFileName}</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                  <span>Upload Struk</span>
                </>
              )}
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-3 text-[11px] text-slate-600">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={simulateDelay}
                onChange={(e) => setSimulateDelay(e.target.checked)}
                className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
              />
              <span>Simulasi Bank Delay</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isDP}
                onChange={(e) => setIsDP(e.target.checked)}
                className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
              />
              <span>Pembayaran DP</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={isProcessing || isScanningOcr}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Kirim Bukti Transfer
          </button>
        </div>
      </form>
    </section>
  );
}