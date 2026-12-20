"use client";

import React, { useState } from "react";
import {
  TrendingUp,
  CheckCircle2,
  ShieldAlert,
  Clock,
  Fingerprint,
  ScanSearch,
  Database,
  Download,
  Check,
  X,
  Eye,
  AlertCircle,
  Loader2,
} from "lucide-react";
import {
  MutasiEntry,
  SalesRecord,
  VerificationResult,
} from "@/types/sahin";
import { formatRupiah } from "@/lib/receiptGenerator";
import { exportSalesToCsv } from "@/lib/verification";

interface SellerDashboardProps {
  salesRecords: SalesRecord[];
  mutasiList: MutasiEntry[];
  activeVerification: VerificationResult | null;
  pendingApproval: VerificationResult | null;
  pendingRecheckCountdown: number | null;
  fraudCount: number;
  fraudAmount: number;
  onApprovePending: () => void;
  onRejectPending: () => void;
}

export function SellerDashboard({
  salesRecords,
  mutasiList,
  activeVerification,
  pendingApproval,
  pendingRecheckCountdown,
  fraudCount,
  fraudAmount,
  onApprovePending,
  onRejectPending,
}: SellerDashboardProps) {
  const [activeTab, setActiveTab] = useState<"recap" | "mutasi">("recap");
  const [showElaOverlay, setShowElaOverlay] = useState(true);

  const verifiedSales = salesRecords.filter(
    (r) => r.status === "SAH" || r.status === "DP MASUK"
  );
  const totalOmzet = verifiedSales.reduce((sum, r) => sum + r.nominal, 0);
  const validCount = verifiedSales.length;
  // Estimate 4 minutes of manual m-banking checking + recap saved per processed transaction
  const minutesSaved = salesRecords.length * 4;

  return (
    <section className="flex flex-col gap-4 lg:h-[calc(100vh-148px)] lg:min-h-[640px] lg:overflow-y-auto lg:pr-1">
      {/* 1. KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-1">
            <span>Total Omzet Terverifikasi</span>
            <TrendingUp className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="text-lg font-extrabold text-[#162B49]">
            {formatRupiah(totalOmzet)}
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
            Real-time Auto-Recap
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-1">
            <span>Transaksi Sah</span>
            <CheckCircle2 className="w-4 h-4 text-[#0F766E]" />
          </div>
          <div className="text-lg font-extrabold text-[#162B49]">
            {validCount} <span className="text-xs font-normal text-slate-500">transaksi</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Status SAH / DP MASUK
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-1">
            <span>Potensi Fraud Dicegah</span>
            <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
          </div>
          <div className="text-lg font-extrabold text-rose-600">
            {fraudCount}{" "}
            <span className="text-xs font-semibold text-rose-500">
              ({formatRupiah(fraudAmount)})
            </span>
          </div>
          <div className="text-[11px] text-rose-500/90 mt-0.5">
            Struk editan / duplikat
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-1">
            <span>Waktu Admin Dihemat</span>
            <Clock className="w-4 h-4 text-[#F59E0B]" />
          </div>
          <div className="text-lg font-extrabold text-[#162B49]">
            {minutesSaved} <span className="text-xs font-normal text-slate-500">menit</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            ~4 mnt/cek mutasi &amp; rekap
          </div>
        </div>
      </div>

      {/* 2. Approval Card (Human-in-the-Loop) */}
      {pendingApproval && (
        <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 shadow-sm shrink-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 flex-1 min-w-[240px]">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wider">
                  Human-in-the-Loop (HITL)
                </span>
                <span className="text-xs font-bold text-[#162B49]">
                  Approval Card — {pendingApproval.transactionId}
                </span>
              </div>
              <p className="text-xs text-slate-700">
                Pemesan: <strong>{pendingApproval.namaPemesan}</strong> • Pesanan:{" "}
                <strong>{pendingApproval.jenisPesanan}</strong> • Klaim:{" "}
                <strong className="text-[#162B49]">
                  {formatRupiah(pendingApproval.nominalKlaim)}
                </strong>{" "}
                ({pendingApproval.bank})
              </p>

              <div className="bg-white/80 rounded-xl p-2.5 border border-amber-200 space-y-1">
                <div className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Alasan Penahanan oleh Agen Sahin AI:
                </div>
                <ul className="list-disc list-inside text-[11px] text-slate-700 space-y-0.5">
                  {pendingApproval.holdReasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 self-center">
              <button
                type="button"
                onClick={onApprovePending}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <Check className="w-4 h-4" />
                Loloskan Pesanan
              </button>
              <button
                type="button"
                onClick={onRejectPending}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EF4444] hover:bg-rose-600 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <X className="w-4 h-4" />
                Tolak &amp; Blokir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pending Recheck Banner */}
      {pendingRecheckCountdown !== null && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 text-xs text-amber-900">
            <Loader2 className="w-4 h-4 text-amber-600 animate-spin shrink-0" />
            <span>
              <strong>PENDING_RECHECK:</strong> Simulasi Bank Delay / Maintenance.
              Sahin AI akan mengecek ulang mutasi otomatis dalam{" "}
              <strong>{pendingRecheckCountdown} detik</strong>...
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-200 text-amber-900 text-xs font-bold">
            {pendingRecheckCountdown}s
          </span>
        </div>
      )}

      {/* 3. Triple-Layer Verification Panel */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#162B49]">
              Panel Analisis Triple-Layer Verification
            </h3>
            <p className="text-[11px] text-slate-500">
              Pemeriksaan berurutan 3 lapis tanpa QR standar untuk bukti transfer
              Indonesia
            </p>
          </div>
          {activeVerification && (
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                activeVerification.decision === "AUTO_APPROVED"
                  ? "bg-emerald-100 text-emerald-800"
                  : activeVerification.decision === "PENDING_RECHECK"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              Keputusan: {activeVerification.decision}
            </span>
          )}
        </div>

        {!activeVerification ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-5 text-center text-xs text-slate-500">
            Belum ada transaksi yang dianalisis. Klik salah satu{" "}
            <strong>Demo Preset</strong> di atas atau kirim bukti transfer melalui
            simulasi WhatsApp di sebelah kiri.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* 3 Layers Breakdown */}
            <div className="lg:col-span-8 space-y-2.5">
              {/* Lapis 1 */}
              <div
                className={`p-3 rounded-xl border ${
                  activeVerification.layer1.passed
                    ? "bg-emerald-50/60 border-emerald-200"
                    : "bg-rose-50/70 border-rose-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#162B49]">
                    <Fingerprint className="w-4 h-4 text-[#0F766E]" />
                    <span>Lapis 1 — Anti-Recycled Slip (Hashing &amp; Duplikat)</span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      activeVerification.layer1.passed
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {activeVerification.layer1.passed ? "UNIK" : "DUPLIKAT"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-700">
                  {activeVerification.layer1.detail}
                </p>
              </div>

              {/* Lapis 2 */}
              <div
                className={`p-3 rounded-xl border ${
                  activeVerification.layer2.passed
                    ? "bg-emerald-50/60 border-emerald-200"
                    : "bg-rose-50/70 border-rose-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#162B49]">
                    <ScanSearch className="w-4 h-4 text-[#0F766E]" />
                    <span>Lapis 2 — Hybrid Vision AI Forensics (ELA)</span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      activeVerification.layer2.passed
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    Skor Risiko: {activeVerification.layer2.riskScore}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-700">
                  {activeVerification.layer2.detail}
                </p>
                {activeVerification.layer2.tamperedRegions.length > 0 && (
                  <div className="mt-1.5 text-[11px] text-rose-700 font-medium">
                    Temuan ELA: {activeVerification.layer2.tamperedRegions.join(" • ")}
                  </div>
                )}
              </div>

              {/* Lapis 3 */}
              <div
                className={`p-3 rounded-xl border ${
                  activeVerification.layer3.passed
                    ? "bg-emerald-50/60 border-emerald-200"
                    : activeVerification.layer3.matchStatus === "BANK_DELAY"
                    ? "bg-amber-50/70 border-amber-300"
                    : "bg-rose-50/70 border-rose-300"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#162B49]">
                    <Database className="w-4 h-4 text-[#0F766E]" />
                    <span>Lapis 3 — Read-Only Mutation Cross-Check (SNAP BI)</span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      activeVerification.layer3.passed
                        ? "bg-emerald-600 text-white"
                        : activeVerification.layer3.matchStatus === "BANK_DELAY"
                        ? "bg-amber-500 text-white"
                        : "bg-rose-600 text-white"
                    }`}
                  >
                    {activeVerification.layer3.matchStatus}
                  </span>
                </div>
                <p className="text-[11px] text-slate-700">
                  {activeVerification.layer3.detail}
                </p>
              </div>
            </div>

            {/* Visual ELA Forensics Receipt Preview */}
            <div className="lg:col-span-4 bg-slate-900 rounded-xl p-3 flex flex-col items-center justify-between text-white">
              <div className="w-full flex items-center justify-between text-[11px] mb-2">
                <span className="font-semibold text-slate-200">
                  Forensik Visual ELA
                </span>
                <button
                  type="button"
                  onClick={() => setShowElaOverlay((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] text-slate-100 cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  {showElaOverlay ? "Mode Asli" : "Mode ELA"}
                </button>
              </div>

              <div className="relative w-36 h-48 rounded-lg overflow-hidden border border-slate-700 bg-white flex items-center justify-center">
                <img
                  src={activeVerification.receiptPreviewUrl}
                  alt="Preview Struk ELA"
                  className={`w-full h-full object-contain transition ${
                    showElaOverlay
                      ? activeVerification.isPresetFraudEla
                        ? "contrast-150 brightness-90 saturate-150"
                        : "contrast-110 brightness-95"
                      : ""
                  }`}
                />
                {showElaOverlay && activeVerification.isPresetFraudEla && (
                  <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute top-[33%] left-[18%] right-[18%] h-[12%] border-2 border-red-500 bg-red-500/25 rounded animate-pulse" />
                    <div className="absolute top-[49%] right-[6%] w-[44%] h-[7%] border border-red-400 bg-red-500/20 rounded" />
                    <span className="absolute bottom-1.5 left-1.5 right-1.5 text-center bg-red-600/90 text-white text-[9px] font-bold py-0.5 rounded">
                      ANOMALI ELA: 91%
                    </span>
                  </div>
                )}
                {showElaOverlay && !activeVerification.isPresetFraudEla && (
                  <span className="absolute bottom-1.5 left-1.5 right-1.5 text-center bg-emerald-600/90 text-white text-[9px] font-bold py-0.5 rounded">
                    ELA BERSIH ({activeVerification.layer2.riskScore}%)
                  </span>
                )}
              </div>

              <div className="w-full text-[10px] text-slate-400 text-center mt-2 truncate">
                Hash: {activeVerification.imageHash}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4. Tabs: Rekap Penjualan & Database Mutasi Read-Only */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col flex-1 min-h-[260px]">
        <div className="px-4 pt-3 pb-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("recap")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "recap"
                  ? "bg-[#162B49] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Rekap Penjualan Otomatis ({salesRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("mutasi")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "mutasi"
                  ? "bg-[#162B49] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Database Mutasi Read-Only ({mutasiList.length})
            </button>
          </div>

          {activeTab === "recap" && (
            <button
              type="button"
              onClick={() => exportSalesToCsv(salesRecords)}
              disabled={salesRecords.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-teal-800 disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
        </div>

        <div className="overflow-x-auto flex-1">
          {activeTab === "recap" ? (
            salesRecords.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada catatan penjualan. Transaksi yang lolos verifikasi
                Sahin AI atau disetujui pemilik toko akan otomatis tercatat di sini.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <th className="py-2.5 px-3 font-semibold">Waktu</th>
                    <th className="py-2.5 px-3 font-semibold">Nama Pemesan</th>
                    <th className="py-2.5 px-3 font-semibold">Pengirim Rekening</th>
                    <th className="py-2.5 px-3 font-semibold">Pesanan</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Nominal</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salesRecords.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {row.waktu}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {row.namaPemesan}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {row.namaPengirim}
                        <span className="ml-1 text-[10px] text-slate-400">
                          ({row.bank})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <div>{row.pesanan}</div>
                        {row.catatan && (
                          <div className="text-[10px] text-slate-400">
                            {row.catatan}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#162B49] whitespace-nowrap">
                        {formatRupiah(row.nominal)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            row.status === "SAH"
                              ? "bg-emerald-100 text-emerald-700"
                              : row.status === "DP MASUK"
                              ? "bg-teal-100 text-teal-800"
                              : row.status === "PENDING"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <th className="py-2.5 px-3 font-semibold">Bank / E-Wallet</th>
                  <th className="py-2.5 px-3 font-semibold">Waktu</th>
                  <th className="py-2.5 px-3 font-semibold">Nama Pengirim</th>
                  <th className="py-2.5 px-3 font-semibold">No. Referensi</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Nominal Masuk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {mutasiList.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                        {m.bank}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                      {m.waktu} WIB
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">
                      {m.namaPengirim}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                      {m.noReferensi}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                      +{formatRupiah(m.nominal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}

