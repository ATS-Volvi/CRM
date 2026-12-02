import React, { useState, useMemo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MessageSquare,
  Send,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  CheckCheck
} from "lucide-react";

interface OpportunityWhatsAppChatProps {
  dealId: string;
  leadId?: string | null;
  clientName: string;
  companyName: string;
  phone: string;
  activities: any[];
  token: string | null;
  onSync: () => void;
  isSyncing?: boolean;
}

export const OpportunityWhatsAppChat: React.FC<OpportunityWhatsAppChatProps> = ({
  dealId,
  leadId,
  clientName,
  companyName,
  phone,
  activities,
  token,
  onSync,
  isSyncing = false
}) => {
  const queryClient = useQueryClient();
  const [messageText, setMessageText] = useState("");
  const [sendError, setSendError] = useState<string | null>(null);

  const cleanPhone = (phone || "").replace(/[^\d+]/g, "");
  const initials = (clientName || companyName || "CX")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Filter WhatsApp / SMS activities and sort chronologically (oldest -> newest)
  const chatMessages = useMemo(() => {
    return activities
      .filter((act) => {
        const t = (act.type || "").toLowerCase();
        const o = (act.outcome || "").toLowerCase();
        return t.includes("whatsapp") || t.includes("sms") || o.includes("whatsapp");
      })
      .slice()
      .sort(
        (a, b) =>
          new Date(a.createdAt || a.date || 0).getTime() -
          new Date(b.createdAt || b.date || 0).getTime()
      );
  }, [activities]);

  const sendMutation = useMutation({
    mutationFn: async (text: string) => {
      if (!phone) {
        throw new Error("No phone number on file for this customer.");
      }
      const res = await fetch("/api/v1/whatsapp/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          leadId: leadId || undefined,
          dealId,
          phone,
          message: text
        })
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || "Failed to send WhatsApp message");
      }
      return res.json();
    },
    onSuccess: () => {
      setMessageText("");
      setSendError(null);
      queryClient.invalidateQueries({ queryKey: ["opportunity-detail", dealId] });
      queryClient.invalidateQueries({ queryKey: ["opportunity-activities", dealId] });
      if (leadId) {
        queryClient.invalidateQueries({ queryKey: ["leadActivities", leadId] });
      }
    },
    onError: (err: any) => {
      setSendError(err?.message || "Could not send WhatsApp message.");
    }
  });

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = messageText.trim();
    if (!trimmed || sendMutation.isPending) return;
    setSendError(null);
    sendMutation.mutate(trimmed);
  };

  const quickReplies = [
    `Hi ${clientName.split(" ")[0] || "there"}, following up on the commercial quotation we shared for ${companyName}. Any questions?`,
    `Could you please share the official Purchase Order (PO) so we can schedule site mobilization?`,
    `Are you available for a quick 5-minute call today to finalize the scope and pricing?`
  ];

  return (
    <div className="space-y-3 pt-1">
      {/* Chat Contact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-emerald-600 text-white text-xs font-black flex items-center justify-center shrink-0 shadow-2xs">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
              {clientName}{" "}
              {companyName && companyName !== clientName && (
                <span className="font-semibold text-slate-500">({companyName})</span>
              )}
            </p>
            <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 font-semibold">
              {phone || "No WhatsApp number on file"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onSync}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 cursor-pointer transition-colors"
            title="Refresh live WhatsApp messages"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? "animate-spin text-emerald-600" : ""}`} />
            <span>Sync</span>
          </button>

          {cleanPhone && (
            <a
              href={`https://wa.me/${cleanPhone.replace("+", "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-emerald-50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 transition-colors"
              title="Open in WhatsApp Web"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Open Web</span>
            </a>
          )}
        </div>
      </div>

      {/* Live Message Thread */}
      <div className="bg-slate-50/80 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3.5 max-h-[260px] overflow-y-auto space-y-2.5">
        {chatMessages.length === 0 ? (
          <div className="py-8 text-center space-y-1">
            <MessageSquare className="w-6 h-6 text-emerald-500/50 mx-auto" />
            <p className="text-xs font-semibold text-slate-500">
              No WhatsApp messages yet on this opportunity.
            </p>
            <p className="text-[11px] text-slate-400">
              Send a message below or pick a quick reply to start chatting.
            </p>
          </div>
        ) : (
          chatMessages.map((msg) => {
            const isInbound =
              (msg.direction || "").toLowerCase() === "inbound" ||
              (msg.outcome || "").toLowerCase().includes("received");
            const body = (msg.notes || msg.outcome || "").trim();
            const timeStr = new Date(msg.createdAt || msg.date).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit"
            });

            return (
              <div
                key={msg.id}
                className={`flex ${isInbound ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs shadow-2xs space-y-1 ${
                    isInbound
                      ? "bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-tl-sm"
                      : "bg-emerald-600 text-white rounded-tr-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{body}</p>
                  <div
                    className={`flex items-center justify-end gap-1 text-[9px] ${
                      isInbound ? "text-slate-400" : "text-emerald-100"
                    }`}
                  >
                    <span>{timeStr}</span>
                    {!isInbound && <CheckCheck className="w-3 h-3" />}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Reply Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
          Quick Reply:
        </span>
        {quickReplies.map((qr, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setMessageText(qr)}
            className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 hover:text-emerald-800 dark:hover:bg-emerald-950/50 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 truncate max-w-[230px] shrink-0 cursor-pointer transition-colors"
            title={qr}
          >
            {qr}
          </button>
        ))}
      </div>

      {sendError && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{sendError}</span>
        </div>
      )}

      {/* Message Composer Input */}
      <form onSubmit={handleSend} className="flex items-center gap-2">
        <input
          type="text"
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder={
            phone
              ? `Message ${clientName} on WhatsApp...`
              : "No phone number available for this customer"
          }
          disabled={!phone || sendMutation.isPending}
          className="flex-1 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!phone || !messageText.trim() || sendMutation.isPending}
          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{sendMutation.isPending ? "Sending..." : "Send"}</span>
        </button>
      </form>
    </div>
  );
};
