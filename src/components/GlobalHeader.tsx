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
} from "lucide-react";
import { PresetId } from "@/types/sahin";

interface GlobalHeaderProps {
  onRunPreset: (presetId: PresetId) => void;
  onResetSandbox: () => void;
  isProcessing: boolean;
  checksUsed: number;
}

export function GlobalHeader({
  onRunPreset,
  onResetSandbox,
  isProcessing,
  checksUsed,
}: GlobalHeaderProps) {
  const remainingQuota = Math.max(0, 30 - checksUsed);

  return (
    <header className="bg-[#162B49] text-white border-b border-slate-700/60 shadow-sm">
      <div className="max-w-[1600px] mx-auto px-4 py-3 flex flex-col gap-3">
        {/* Top Row: Logo + Security Badge + Quota/Reset */}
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
                  Prototype Sandbox v1.0
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Autonomous Payment Verification &amp; Sales Auto-Recap Agent
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-600/60 text-[11px] text-slate-200">
              <Lock className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>
                Akses Read-Only (SNAP BI) • Tanpa PIN/Password/OTP • Enkripsi
                AES-256 • Auto-Purge 30 Hari
              </span>
            </div>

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
              title="Reset simulasi ke kondisi awal"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Bottom Row: 4 Demo Presets */}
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

