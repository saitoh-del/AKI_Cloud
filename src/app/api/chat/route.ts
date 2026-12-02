import Anthropic from "@anthropic-ai/sdk";
import { runSalesTurn, type ChatTurn } from "@/lib/ai";
import type { QuoteResult } from "@/lib/pricing/types";
import { isModeId } from "@/lib/modes";
import { getAllChunks } from "@/lib/knowledge/store";
import { searchChunks } from "@/lib/knowledge/search";

export const maxDuration = 300;

/** 画面に送るイベント(1行に1つの JSON) */
export type ChatEvent =
  | { type: "sources"; sources: { docName: string; excerpt: string }[] }
  | { type: "text"; text: string }
  | { type: "quote"; quote: Extract<QuoteResult, { ok: true }> }
  | { type: "error"; message: string }
  | { type: "done" };

function isChatTurns(value: unknown): value is ChatTurn[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (t) =>
        t &&
        (t.role === "user" || t.role === "assistant") &&
        typeof t.content === "string" &&
        t.content.trim() !== "",
    ) &&
    value[value.length - 1].role === "user"
  );
}

function errorMessage(err: unknown): string {
  if (
    err instanceof Anthropic.AuthenticationError ||
    (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN)
  ) {
    return "AI の API キーが正しく設定されていません(ANTHROPIC_API_KEY を確認してください)。";
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "AI の利用が混み合っています。少し待ってからもう一度お試しください。";
  }
  if (err instanceof Anthropic.APIError) {
    return `AI との通信でエラーが発生しました(${err.status ?? "不明"})。`;
  }
  return "予期しないエラーが発生しました。";
}

export async function POST(request: Request) {
  let body: { mode?: unknown; messages?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "リクエストの形式が正しくありません" }, { status: 400 });
  }
  const mode = isModeId(body.mode) ? body.mode : "consult";
  if (!isChatTurns(body.messages)) {
    return Response.json({ error: "メッセージが空です" }, { status: 400 });
  }
  const history = body.messages;

  // 直近のユーザー発言(と1つ前の発言)で社内資料を検索する
  const userTurns = history.filter((t) => t.role === "user");
  const query = userTurns.slice(-2).map((t) => t.content).join("\n");
  const hits = searchChunks(query, await getAllChunks(), 6);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) =>
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));

      send({
        type: "sources",
        sources: hits.map((h) => ({
          docName: h.chunk.docName,
          excerpt: h.chunk.text.slice(0, 120),
        })),
      });

      try {
        const end = await runSalesTurn({
          mode,
          history,
          hits,
          signal: request.signal,
          onText: (text) => send({ type: "text", text }),
          onQuote: (quote) => {
            if (quote.ok) send({ type: "quote", quote });
          },
        });
        if (end === "refusal") {
          send({ type: "error", message: "この内容には AI が回答できませんでした。表現を変えてお試しください。" });
        } else if (end === "max_tokens") {
          send({ type: "error", message: "回答が長くなりすぎたため途中で終了しました。" });
        } else if (end === "too_many_tools") {
          send({ type: "error", message: "計算の手順が多すぎたため途中で終了しました。条件を絞ってもう一度お試しください。" });
        }
      } catch (err) {
        if (!request.signal.aborted) {
          console.error("chat error", err);
          send({ type: "error", message: errorMessage(err) });
        }
      }
      send({ type: "done" });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
