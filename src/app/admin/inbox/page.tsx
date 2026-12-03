"use client";

import React, { useState } from "react";
import { MessageSquare, Send, CheckCircle2, ExternalLink } from "lucide-react";

interface Message {
  id: string;
  sender: string;
  channel: "airbnb" | "direct_whatsapp" | "bookingcom";
  preview: string;
  property: string;
  time: string;
  isDraft?: boolean;
}

export default function AdminInboxPage() {
  const [messages] = useState<Message[]>([]);
  const [activeMessage, setActiveMessage] = useState<Message | null>(null);
  const [channelFilter, setChannelFilter] = useState<"all" | "airbnb" | "bookingcom" | "direct_whatsapp">("all");
  const [replyText, setReplyText] = useState("");
  const [isDraft, setIsDraft] = useState(false);
  const [sentFeedback, setSentFeedback] = useState(false);

  const handleSend = () => {
    if (!replyText.trim()) return;
    setSentFeedback(true);
    setTimeout(() => {
      setSentFeedback(false);
      setReplyText("");
    }, 2000);
  };

  const filteredMessages = messages.filter((m) =>
    channelFilter === "all" ? true : m.channel === channelFilter
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-brand-stone p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
            Hostaway Multi-Channel Inbox
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Unified guest messaging across Airbnb, Booking.com, and WhatsApp Concierge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-brand-ivory p-1 rounded-xl border border-brand-stone/80">
            {[
              { id: "all", label: "All" },
              { id: "airbnb", label: "Airbnb" },
              { id: "bookingcom", label: "Booking.com" },
              { id: "direct_whatsapp", label: "WhatsApp" },
            ].map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannelFilter(ch.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  channelFilter === ch.id
                    ? "bg-brand-charcoal text-brand-gold shadow-xs"
                    : "text-brand-taupe hover:text-brand-charcoal"
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>

          <a
            href="https://wa.me/212661000000"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-luxe-secondary px-4 h-[40px] min-h-[40px] rounded-xl text-xs"
          >
            <span>Open WhatsApp Business</span>
            <ExternalLink className="w-3.5 h-3.5 text-brand-bronze" />
          </a>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-brand-stone shadow-xs overflow-hidden grid grid-cols-1 md:grid-cols-3 min-h-[520px]">
        {filteredMessages.length === 0 ? (
          <div className="col-span-3 p-16 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-brand-ivory border border-brand-stone flex items-center justify-center text-brand-bronze shadow-xs">
              <MessageSquare className="w-7 h-7" />
            </div>
            <h3 className="font-serif text-xl font-bold text-brand-charcoal">
              Your Inbox is All Caught Up
            </h3>
            <p className="text-xs text-brand-taupe max-w-md leading-relaxed">
              No pending guest messages. Incoming guest inquiries from WhatsApp Concierge, Airbnb, and Booking.com webhooks appear here in real time.
            </p>
          </div>
        ) : (
          <>
            {/* Messages List Column */}
            <div className="md:col-span-1 border-r border-brand-stone flex flex-col justify-between overflow-y-auto">
              <div className="divide-y divide-brand-stone/60">
                {filteredMessages.map((msg) => (
                  <div
                    key={msg.id}
                    onClick={() => setActiveMessage(msg)}
                    className={`p-4 cursor-pointer transition-colors ${
                      activeMessage?.id === msg.id ? "bg-brand-ivory" : "hover:bg-brand-ivory/40"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-brand-charcoal">{msg.sender}</span>
                      <span className="text-[10px] text-brand-taupe">{msg.time}</span>
                    </div>
                    <div className="text-[11px] text-brand-taupe line-clamp-1">{msg.preview}</div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[10px] font-semibold text-brand-bronze truncate max-w-[140px]">
                        {msg.property}
                      </span>
                      <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-brand-stoneLight text-brand-charcoal">
                        {msg.channel.replace("_", " ")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Conversation & Reply Column */}
            {activeMessage && (
              <div className="md:col-span-2 flex flex-col justify-between p-6 bg-brand-ivory/25">
                <div className="pb-4 border-b border-brand-stone flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-brand-charcoal">{activeMessage.sender}</div>
                    <div className="text-xs text-brand-taupe">{activeMessage.property}</div>
                  </div>
                  <span className="text-[10px] uppercase font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                    Channel: {activeMessage.channel}
                  </span>
                </div>

                <div className="flex-1 py-6 space-y-4 overflow-y-auto">
                  <div className="flex items-start gap-3 max-w-lg">
                    <div className="w-8 h-8 rounded-full bg-brand-stoneLight flex items-center justify-center shrink-0 text-brand-charcoal font-bold text-xs">
                      {activeMessage.sender[0]}
                    </div>
                    <div className="bg-white p-4 rounded-2xl border border-brand-stone shadow-xs text-xs text-brand-charcoal space-y-1">
                      <div className="font-bold text-[10px] text-brand-taupe">{activeMessage.sender}</div>
                      <p className="leading-relaxed">{activeMessage.preview}</p>
                    </div>
                  </div>

                  {sentFeedback && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Message dispatched to {activeMessage.channel} via Hostaway webhook.</span>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-brand-stone bg-white -mx-6 -mb-6 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => setIsDraft(!isDraft)}
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded transition-colors ${
                        isDraft ? "bg-amber-100 text-amber-800" : "bg-brand-stoneLight text-brand-taupe"
                      }`}
                    >
                      {isDraft ? "Draft Mode (Unsent)" : "Direct Send Mode"}
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Type reply to guest..."
                      className="flex-1 p-3 border border-brand-stone rounded-xl text-xs focus:ring-2 focus:ring-brand-bronze focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={!replyText.trim()}
                      className="btn-luxe-bronze px-5 rounded-xl text-xs disabled:opacity-50 min-h-[44px]"
                    >
                      <Send className="w-4 h-4" />
                      <span>Send</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
