"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { MODES, type ModeId } from "@/lib/modes";
import type { ChatEvent } from "./api/chat/route";
import QuoteBox, { type OkQuote } from "./quote-box";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: { docName: string; excerpt: string }[];
  quotes?: OkQuote[];
  error?: string;
}

const MODE_IDS = Object.keys(MODES) as ModeId[];

export default function Chat() {
  const [mode, setMode] = useState<ModeId>("consult");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function changeMode(next: ModeId) {
    if (busy || next === mode) return;
    setMode(next);
    setMessages([]);
  }

  function updateLast(fn: (m: Message) => Message) {
    setMessages((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1])]);
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    const history: Message[] = [...messages, { role: "user", content: text }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          mode,
          messages: history
            .filter((m) => m.content.trim() !== "")
            .map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? `エラー (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as ChatEvent;
          if (event.type === "text") {
            updateLast((m) => ({ ...m, content: m.content + event.text }));
          } else if (event.type === "sources") {
            updateLast((m) => ({ ...m, sources: event.sources }));
          } else if (event.type === "quote") {
            updateLast((m) => ({ ...m, quotes: [...(m.quotes ?? []), event.quote] }));
          } else if (event.type === "error") {
            updateLast((m) => ({ ...m, error: event.message }));
          }
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        updateLast((m) => ({
          ...m,
          error: err instanceof Error ? err.message : "通信に失敗しました",
        }));
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  const current = MODES[mode];

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col px-4">
      <div className="flex flex-wrap gap-2 py-3">
        {MODE_IDS.map((id) => (
          <button
            key={id}
            onClick={() => changeMode(id)}
            disabled={busy}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${
              id === mode
                ? "border-accent bg-accent text-white"
                : "border-neutral-300 bg-white text-neutral-700 hover:border-accent"
            } disabled:opacity-60`}
          >
            {MODES[id].label}
          </button>
        ))}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto rounded-lg border border-neutral-200 bg-white p-4">
        {messages.length === 0 ? (
          <div className="py-10 text-center text-neutral-500">
            <p className="text-lg font-bold text-neutral-700">{current.label}</p>
            <p className="mt-1 text-sm">{current.description}</p>
            <p className="mt-6 text-xs">
              「社内資料」に登録した資料をもとに回答します。
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                {m.role === "user" ? (
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-blue-50 px-4 py-2.5 text-sm leading-relaxed">
                    {m.content}
                  </div>
                ) : (
                  <div className="max-w-full">
                    <div className="answer text-sm">
                      {m.content ? (
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                      ) : !m.error ? (
                        <p className="animate-pulse text-neutral-400">考え中…</p>
                      ) : null}
                    </div>
                    {m.quotes?.map((q, j) => <QuoteBox key={j} quote={q} />)}
                    {m.error && (
                      <p className="mt-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
                        {m.error}
                      </p>
                    )}
                    {m.sources && m.sources.length > 0 && (
                      <details className="mt-2 text-xs text-neutral-500">
                        <summary className="cursor-pointer">
                          参照した社内資料({new Set(m.sources.map((s) => s.docName)).size}件)
                        </summary>
                        <ul className="mt-1 space-y-1 pl-4">
                          {m.sources.map((s, j) => (
                            <li key={j}>
                              <span className="font-medium">{s.docName}</span>: {s.excerpt}…
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="py-3">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={current.placeholder}
            rows={3}
            className="flex-1 resize-none rounded-lg border border-neutral-300 bg-white p-3 text-sm focus:border-accent focus:outline-none"
          />
          <div className="flex flex-col gap-2">
            {busy ? (
              <button
                onClick={() => abortRef.current?.abort()}
                className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm"
              >
                停止
              </button>
            ) : (
              <button
                onClick={send}
                disabled={!input.trim()}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
              >
                送信
              </button>
            )}
            {messages.length > 0 && !busy && (
              <button
                onClick={() => setMessages([])}
                className="rounded-lg px-4 py-1 text-xs text-neutral-500 hover:text-neutral-800"
              >
                新しい会話
              </button>
            )}
          </div>
        </div>
        <p className="mt-1 text-xs text-neutral-400">
          Ctrl(⌘)+Enter で送信。AI の回答は必ず内容を確認してから使ってください。
        </p>
      </div>
    </div>
  );
}
