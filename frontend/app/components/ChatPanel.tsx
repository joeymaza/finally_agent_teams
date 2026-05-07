"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import type { ChatAction, ChatMessage } from "../lib/types";

type ChatPanelProps = {
  open: boolean;
  onClose: () => void;
  onAfterReply: () => void;
};

export function ChatPanel({ open, onClose, onAfterReply }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setError(null);
    const userMsg: ChatMessage = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);
    try {
      const res = await api.chat(text);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: res.message, actions: res.actions ?? [] },
      ]);
      onAfterReply();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chat failed");
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <aside
      className="bg-[#131a23] border-l border-[#2a3340] flex flex-col h-full"
      aria-label="AI chat"
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#2a3340]">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-widest text-[#ecad0a]">
            FinAlly Copilot
          </h2>
          <p className="text-[10px] text-[#8a96a3]">
            Ask about your portfolio or instruct a trade
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-[#8a96a3] hover:text-[#ef4444] text-lg leading-none"
          aria-label="Close chat"
        >
          ×
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {messages.length === 0 && !sending && (
          <div className="text-xs text-[#8a96a3] italic">
            Try: &ldquo;What is my biggest position?&rdquo; or &ldquo;Buy 5 shares of NVDA&rdquo;.
          </div>
        )}
        {messages.map((m, i) => (
          <Bubble key={i} message={m} />
        ))}
        {sending && (
          <div className="flex items-center gap-2 text-xs text-[#8a96a3]">
            <Spinner />
            FinAlly is thinking…
          </div>
        )}
        {error && (
          <div className="text-xs text-[#ef4444]" role="alert">
            {error}
          </div>
        )}
      </div>

      <form
        onSubmit={send}
        className="border-t border-[#2a3340] p-2 flex items-end gap-2"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(e as unknown as React.FormEvent);
            }
          }}
          placeholder="Message FinAlly…"
          aria-label="Chat message"
          rows={2}
          className="flex-1 bg-[#0d1117] border border-[#2a3340] rounded px-2 py-1.5 text-sm resize-none focus:outline-none focus:border-[#753991]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="px-3 py-2 rounded text-sm font-medium text-white bg-[#753991] hover:bg-[#5d2f74] disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </aside>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] px-3 py-2 rounded-lg text-sm whitespace-pre-wrap ${
          isUser
            ? "bg-[#209dd7] text-white"
            : "bg-[#1a2230] border border-[#2a3340] text-[#d6dde6]"
        }`}
      >
        <div>{message.content}</div>
        {Array.isArray(message.actions) && message.actions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {message.actions.map((a, i) => (
              <ActionChip key={i} action={a} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ActionChip({ action }: { action: ChatAction }) {
  const ok = action.success;
  return (
    <span
      className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
        ok
          ? "border-[#16a34a] text-[#16a34a]"
          : "border-[#ef4444] text-[#ef4444]"
      }`}
      title={action.detail}
    >
      {ok ? "✓" : "✗"} {action.kind}: {action.detail}
    </span>
  );
}

function Spinner() {
  return (
    <span
      className="inline-block w-3 h-3 border-2 border-[#8a96a3] border-t-transparent rounded-full animate-spin"
      aria-hidden
    />
  );
}
