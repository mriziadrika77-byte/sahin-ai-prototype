"use client";

import React from "react";
import {
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  ShieldAlert,
  CopyX,
  RotateCcw,
  Lock,
  RefreshCw,
  LogOut,
  ExternalLink,
  Cpu,
  MessageCircle,
  KeyRound,
} from "lucide-react";
import {
  PresetId,
  WhatsAppConnectionStatus,
  WhatsAppStatusResponse,
} from "@/types/sahin";

interface GlobalHeaderProps {
  onRunPreset: (presetId: PresetId) => void;
  onResetSandbox: () => void;
  isProcessing: boolean;
  checksUsed: number;
  waStatus: WhatsAppStatusResponse | null;
  onRefreshStatus: () => void;
  isAuthenticated: boolean;
  onOpenAuthModal: () => void;
  onLogout: () => void;
}

function getStatusStyle(status: WhatsAppConnectionStatus | undefined) {
  switch (status) {
    case "Connected":
      return {
        dot: "bg-emerald-400",
        pill: "bg-emerald-950/60 border-emerald-500/40 text-emerald-200",
      };
    case "Disconnected":
      return {
        dot: "bg-amber-400",
        pill: "bg-amber-950/60 border-amber-500/40 text-amber-200",
      };
    case "Connection Error":
      return {
        dot: "bg-rose-400",
        pill: "bg-rose-950/60 border-rose-500/40 text-rose-200",
      };
    case "Configuration Required":
    default:
      return {
        dot: "bg-slate-400",
        pill: "bg-slate-800/80 border-slate-600/60 text-slate-300",
      };
  }
}

export function GlobalHeader({
  onRunPreset,
  onResetSandbox,
  isProcessing,
  checksUsed,
  waStatus,
  onRefreshStatus,
  isAuthenticated,
  onOpenAuthModal,
  onLogout,
}: GlobalHeaderProps) {
  const remainingQuota = Math.max(0, 30 - checksUsed);
  const statusStyle = getStatusStyle(waStatus?.status);
  const geminiConnected = waStatus?.geminiStatus === "Gemini Connected";

  return (
    <header className="bg-[#162B49] text-white border-b border-slate-700/60 shadow-sm">
      <div className="max-w-[1600px] mx-auto px-4 py-3 flex flex-col gap-3">
        {/* Top Row: Logo + Real Connection Statuses + Auth + Quota/Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F766E] flex items-center justify-center shadow-inner border border-teal-400/30">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">
                  Sahin AI
                </h1>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/30">
                  +{waStatus?.businessNumber || "6285175397197"}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Autonomous Payment Verification &amp; Sales Auto-Recap Agent
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Real-time WhatsApp / Fonnte Status */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-medium ${statusStyle.pill}`}
              title={waStatus?.detail || "Memeriksa status koneksi WhatsApp..."}
            >
              <span className={`w-2 h-2 rounded-full ${statusStyle.dot}`} />
              <span>WA: {waStatus?.status || "Checking..."}</span>
              <button
                type="button"
                onClick={onRefreshStatus}
                className="ml-0.5 text-current/80 hover:text-white cursor-pointer"
                title="Periksa ulang status Fonnte & Gemini"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>

            {/* Real-time Gemini AI Status */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-medium ${
                geminiConnected
                  ? "bg-teal-950/60 border-teal-500/40 text-teal-200"
                  : "bg-rose-950/60 border-rose-500/40 text-rose-200"
              }`}
              title={waStatus?.geminiDetail || "Memeriksa status Gemini API..."}
            >
              <Cpu className="w-3 h-3" />
              <span>{waStatus?.geminiStatus || "Gemini: Checking..."}</span>
            </div>

            {/* Webhook Status */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-medium ${
                waStatus?.webhookActive
                  ? "bg-emerald-950/50 border-emerald-500/30 text-emerald-200"
                  : "bg-amber-950/50 border-amber-500/30 text-amber-200"
              }`}
            >
              <MessageCircle className="w-3 h-3" />
              <span>
                {waStatus?.webhookActive ? "Webhook Active" : "Webhook Local"}
              </span>
            </div>

            {waStatus && waStatus.status !== "Connected" && (
              <a
                href="https://fonnte.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white transition"
              >
                <ExternalLink className="w-3 h-3" />
                Hubungkan WA
              </a>
            )}

            <div className="hidden 2xl:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-600/60 text-[11px] text-slate-200">
              <Lock className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>
                Akses Read-Only (SNAP BI) • Tanpa PIN/Password/OTP • Enkripsi
                AES-256 • Auto-Purge 30 Hari
              </span>
            </div>

            {/* Admin Auth Button / Logout (modal-based, never replaces layout) */}
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-700/80 hover:bg-rose-700 text-xs font-medium text-white transition cursor-pointer"
                title="Sesi Admin WA Aktif (klik untuk keluar)"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar Admin
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-700/80 hover:bg-slate-600 border border-slate-500/50 text-xs font-medium text-slate-100 transition cursor-pointer"
                title="Masuk untuk melihat pesan & transaksi WhatsApp asli"
              >
                <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                Login Admin WA
              </button>
            )}

            <div className="px-2.5 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700 text-xs text-slate-200">
              Kuota:{" "}
              <span className="font-bold text-teal-300">
                {remainingQuota}/30
              </span>
            </div>

            <button
              type="button"
              onClick={onResetSandbox}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-700/70 hover:bg-slate-600 text-xs font-medium text-slate-100 transition cursor-pointer"
              title="Reset tampilan simulasi (data transaksi WA asli tetap aman)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Bottom Row: 4 Demo Presets (preserved for testing) */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-700/50">
          <span className="text-xs font-semibold text-slate-300 mr-1 uppercase tracking-wider">
            Demo Presets:
          </span>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onRunPreset("preset-1")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Skenario 1 — Aman (Rp185.000)
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onRunPreset("preset-2")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/90 hover:bg-amber-500 disabled:opacity-50 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Skenario 2 — Nominal Besar (Rp620.000)
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onRunPreset("preset-3")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Skenario 3 — Bukti Editan (Rp350.000)
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onRunPreset("preset-4")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 border border-slate-500/60 disabled:opacity-50 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
          >
            <CopyX className="w-3.5 h-3.5 text-rose-300" />
            Skenario 4 — Struk Duplikat (Recycled Slip)
          </button>
        </div>
      </div>
    </header>
  );
}
