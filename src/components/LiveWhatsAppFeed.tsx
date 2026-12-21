"use client";

import React, { useState } from "react";
import {
  Bot,
  CheckCheck,
  Send,
  Store,
  Phone,
  Loader2,
  UserCheck,
  Sparkles,
  Info,
} from "lucide-react";
import { LiveChatMessageRecord } from "@/types/sahin";

export interface ConversationMetaUI {
  senderPhone: string;
  senderName: string;
  replyMode: "auto" | "manual";
  unreadCount: number;
  lastMessageAt: number;
}

interface LiveWhatsAppFeedProps {
  messages: LiveChatMessageRecord[];
  conversations: ConversationMetaUI[];
  businessNumber: string;
  geminiConnected: boolean;
  waConnected: boolean;
  onMessageSent: () => void;
  onToggleReplyMode: (senderPhone: string, nextMode: "auto" | "manual") => void;
  onMarkRead: (senderPhone: string) => void;
}

export function LiveWhatsAppFeed({
  messages,
  conversations,
  businessNumber,
  geminiConnected,
  waConnected,
  onMessageSent,
  onToggleReplyMode,
  onMarkRead,
}: LiveWhatsAppFeedProps) {
  const [selectedPhone, setSelectedPhone] = useState<string>("");
  const [replyText, setReplyText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastDeliveryStatus, setLastDeliveryStatus] = useState<string | null>(null);

  const activePhone =
    selectedPhone || (conversations.length > 0 ? conversations[0].senderPhone : "");

  const activeConv = conversations.find((c) => c.senderPhone === activePhone);
  const filteredMessages = activePhone
    ? messages.filter((m) => m.senderPhone === activePhone)
    : messages;

  const handleSelectConv = (phone: string) => {
    setSelectedPhone(phone);
    onMarkRead(phone);
  };

  const handleSendManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = activePhone.trim();
    if (!target || !replyText.trim() || isSending) return;

    setIsSending(true);
    setSendError(null);
    setLastDeliveryStatus(null);
    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, message: replyText.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setSendError(data.error || "Gagal mengirim pesan via Fonnte.");
        return;
      }
      setReplyText("");
      setLastDeliveryStatus(`Terkirim ke ${target} via Fonnte API`);
      onMessageSent();
    } catch {
      setSendError("Koneksi gagal saat mengirim pesan.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section className="flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden lg:h-[calc(100vh-148px)] lg:min-h-[640px]">
      {/* WhatsApp Business Header */}
      <div className="bg-[#075E54] text-white px-4 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-emerald-400/20 border border-emerald-300/40 flex items-center justify-center">
            <Store className="w-5 h-5 text-emerald-100" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold">Toko Berkah Jaya (LIVE)</h2>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/30 text-emerald-100 font-medium">
                +{businessNumber}
              </span>
            </div>
            <p className="text-[11px] text-emerald-100/80">
              {waConnected ? "WA Terhubung" : "WA Terputus"} •{" "}
              {geminiConnected ? "Gemini AI Aktif" : "Gemini AI Offline"}
            </p>
          </div>
        </div>
        <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/20 text-emerald-100">
          {conversations.length} chat
        </span>
      </div>

      {/* Customer Conversations Strip + Reply Mode Toggle */}
      {conversations.length > 0 && (
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 flex flex-col gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {conversations.map((conv) => {
              const isSelected = conv.senderPhone === activePhone;
              return (
                <button
                  key={conv.senderPhone}
                  type="button"
                  onClick={() => handleSelectConv(conv.senderPhone)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    isSelected
                      ? "bg-[#075E54] text-white border-[#075E54]"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span>{conv.senderName}</span>
                  <span className="text-[10px] opacity-75">
                    ({conv.senderPhone.slice(-4)})
                  </span>
                  {conv.unreadCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-900 text-[10px] font-bold">
                      {conv.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeConv && (
            <div className="flex items-center justify-between text-[11px] text-slate-600">
              <span>
                Pelanggan: <strong>{activeConv.senderName}</strong> (+
                {activeConv.senderPhone})
              </span>
              <div className="inline-flex rounded-md bg-slate-200 p-0.5">
                <button
                  type="button"
                  onClick={() => onToggleReplyMode(activeConv.senderPhone, "auto")}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                    activeConv.replyMode === "auto"
                      ? "bg-[#0F766E] text-white"
                      : "text-slate-600"
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  Auto AI Reply
                </button>
                <button
                  type="button"
                  onClick={() => onToggleReplyMode(activeConv.senderPhone, "manual")}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                    activeConv.replyMode === "manual"
                      ? "bg-[#162B49] text-white"
                      : "text-slate-600"
                  }`}
                >
                  <UserCheck className="w-3 h-3" />
                  Manual Reply
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Chat Stream */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#ECE5DD]">
        {filteredMessages.length === 0 ? (
          <div className="bg-white/90 rounded-xl p-4 text-center text-xs text-slate-600 shadow-xs my-6 space-y-1.5">
            <p className="font-semibold text-[#075E54]">
              Siap menerima pesan WhatsApp asli
            </p>
            <p>
              Kirimkan pesan atau foto bukti transfer ke nomor{" "}
              <strong>+{businessNumber}</strong> dari WhatsApp HP Anda.
            </p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const isOut = msg.direction === "out";
            return (
              <div
                key={msg.id}
                className={`flex ${isOut ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-xs shadow-xs ${
                    isOut
                      ? "bg-[#DCF8C6] text-slate-800 rounded-tr-none"
                      : "bg-white text-slate-800 rounded-tl-none"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5 text-[10px] font-bold text-[#075E54]">
                    {isOut ? (
                      <>
                        <Bot className="w-3 h-3" />
                        <span>{msg.senderName}</span>
                      </>
                    ) : (
                      <>
                        <Phone className="w-3 h-3" />
                        <span>
                          {msg.senderName} ({msg.senderPhone})
                        </span>
                      </>
                    )}
                  </div>
                  <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>
                  {msg.mediaUrl && (
                    <p className="mt-1 text-[10px] text-teal-700 underline break-all">
                      Lampiran: {msg.mediaUrl}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500">
                    <span>{msg.timestamp}</span>
                    {isOut && <CheckCheck className="w-3 h-3 text-sky-500" />}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Manual Reply via Fonnte */}
      <form
        onSubmit={handleSendManual}
        className="p-3 bg-slate-50 border-t border-slate-200 space-y-2 shrink-0"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={selectedPhone || activePhone}
            onChange={(e) => setSelectedPhone(e.target.value)}
            placeholder="No. WA Pembeli (628xxx)"
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
          />
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Ketik balasan manual ke WhatsApp pembeli..."
            className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]"
          />
        </div>

        {sendError && <p className="text-[11px] text-rose-600">{sendError}</p>}
        {lastDeliveryStatus && (
          <p className="text-[11px] text-emerald-700">{lastDeliveryStatus}</p>
        )}

        <button
          type="submit"
          disabled={isSending || !replyText.trim() || !activePhone.trim()}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#075E54] hover:bg-[#064e46] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
        >
          {isSending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
          Kirim Balasan WhatsApp (Fonnte)
        </button>

        <p className="text-[10px] text-slate-500 flex items-start gap-1">
          <Info className="w-3 h-3 shrink-0 mt-0.5" />
          <span>
            Balasan dari dashboard langsung dikirim ke WA pembeli dan tersimpan. Pesan yang diketik langsung dari aplikasi WA HP penjual tidak selalu disinkronkan oleh webhook Fonnte.
          </span>
        </p>
      </form>
    </section>
  );
}
