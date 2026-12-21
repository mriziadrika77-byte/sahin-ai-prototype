"use client";

import React, { useState } from "react";
import { Lock, LogIn, ShieldAlert, Loader2, X } from "lucide-react";

interface LiveAuthGateProps {
  authConfigured: boolean;
  onLoginSuccess: () => void;
  onClose?: () => void;
}

export function LiveAuthGate({
  authConfigured,
  onLoginSuccess,
  onClose,
}: LiveAuthGateProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { authenticated?: boolean; error?: string };
      if (!res.ok || !data.authenticated) {
        setError(data.error || "Gagal masuk ke Dashboard Penjual.");
        return;
      }
      setPassword("");
      onLoginSuccess();
    } catch {
      setError("Terjadi kesalahan jaringan saat mencoba login.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl p-6 max-w-md w-full relative">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-3 mb-4 pr-6">
          <div className="w-10 h-10 rounded-xl bg-[#162B49] text-white flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#162B49]">
              Autentikasi Admin WhatsApp Asli
            </h2>
            <p className="text-xs text-slate-500">
              Lindungi data pembeli, nomor WA, dan bukti transfer asli.
            </p>
          </div>
        </div>

        {!authConfigured ? (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold mb-1">
                DASHBOARD_ADMIN_PASSWORD belum diatur
              </p>
              <p className="text-amber-800/90">
                Silakan atur{" "}
                <code className="bg-amber-100 px-1 rounded font-mono">
                  DASHBOARD_ADMIN_PASSWORD
                </code>{" "}
                pada file <code className="bg-amber-100 px-1 rounded font-mono">.env</code>{" "}
                lalu restart server.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password Pemilik Toko
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password dashboard..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
                autoFocus
                required
              />
            </div>

            {error && (
              <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#162B49] hover:bg-[#1e3a61] text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              Buka Data WhatsApp Asli
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
