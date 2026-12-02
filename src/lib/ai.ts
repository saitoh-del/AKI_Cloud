import Anthropic from "@anthropic-ai/sdk";
import { MODES, type ModeId } from "./modes";
import type { SearchHit } from "./knowledge/types";
import { loadPriceMaster } from "./pricing/master";
import { pricingTools, runPricingTool } from "./pricing/tools";
import type { QuoteResult } from "./pricing/types";

export const MODEL = "claude-opus-5-5";

/** 1回の質問で AI がツールを呼べる回数の上限(無限ループ防止) */
const MAX_TOOL_ROUNDS = 6;

const client = new Anthropic();

const BASE_SYSTEM = `あなたは「AI営業マン」です。電子カルテを販売する会社で、社内の営業担当者を支える、経験豊富で誠実な営業アシスタントとして振る舞ってください。

# 基本方針
- 日本語で、営業担当がそのまま使える実務的な形で答える。
- 社内資料(<資料> タグで渡されます)に書かれている内容を最優先の根拠にする。資料を使った箇所には、文末に【出典: 資料名】を付ける。
- 資料にない仕様・納期・契約条件・実績を作らない。分からないことは【要確認】と書き、誰に確認すべきかを添える。
- お客様に不利益になる約束、誇大な表現、他社を不当におとしめる表現は提案しない。
- 個人情報や機密情報は、目の前の業務に必要な範囲でのみ扱う。

# 価格の扱い(最重要)
- 料金・金額・見積もりに関わる質問には、必ず get_price_list または calculate_quote ツールを使う。
- 金額は、ツールの結果に書かれた数字だけを使う。自分で足し算・掛け算・割引計算をしない。ツールにない値引きや特別価格を提案しない。
- 見積もりに必要な条件(プラン、数量、オプション、契約月数)が分からないときは、推測せず営業担当に確認する。
- ツールの結果に警告(warnings)があれば、回答の冒頭で必ずそのまま伝える。
- ツールがエラーを返したら、その内容を伝え、条件を確認し直す。

# 書き方
- 結論を先に書き、見出しや箇条書きで読みやすく整理する。
- 長くなりすぎないようにし、必要なら「さらに詳しく」の選択肢を最後に示す。`;

function systemPrompt(mode: ModeId): string {
  return `${BASE_SYSTEM}\n\n# 現在のモード: ${MODES[mode].label}\n${MODES[mode].instructions}`;
}

function formatContext(hits: SearchHit[]): string {
  if (hits.length === 0) {
    return "<資料>\n(関連する社内資料は見つかりませんでした。一般的な知識で答える場合はその旨を明記してください)\n</資料>";
  }
  const body = hits
    .map((h) => `<資料 名前="${h.chunk.docName}">\n${h.chunk.text}\n</資料>`)
    .join("\n\n");
  return `以下は質問に関連する社内資料の抜粋です。\n\n${body}`;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type TurnEnd = "done" | "refusal" | "max_tokens" | "too_many_tools";

/**
 * 会話履歴の最後のユーザー発言に資料の抜粋を添えて Claude に送る。
 * AI が価格ツールを呼んだら計算して結果を返し、回答が終わるまで繰り返す。
 */
export async function runSalesTurn(args: {
  mode: ModeId;
  history: ChatTurn[];
  hits: SearchHit[];
  signal: AbortSignal;
  onText: (text: string) => void;
  onQuote: (quote: QuoteResult) => void;
}): Promise<TurnEnd> {
  const { mode, history, hits, signal, onText, onQuote } = args;
  const master = loadPriceMaster();
  const tools = pricingTools(master);
  const last = history[history.length - 1];
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.slice(0, -1).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: `${formatContext(hits)}\n\n---\n\n${last.content}` },
  ];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const stream = client.beta.messages.stream(
      {
        model: MODEL,
        max_tokens: 64000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        cache_control: { type: "ephemeral" },
        system: [{ type: "text", text: systemPrompt(mode) }],
        tools,
        messages,
      },
      { signal },
    );
    stream.on("text", onText);
    const message = await stream.finalMessage();

    if (message.stop_reason === "refusal") return "refusal";
    if (message.stop_reason === "max_tokens") return "max_tokens";

    const toolUses = message.content.filter(
      (b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use",
    );
    if (message.stop_reason !== "tool_use" || toolUses.length === 0) return "done";

    // 思考ブロックを含む応答をそのまま履歴に戻してから、ツールの結果を返す
    messages.push({ role: "assistant", content: message.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = toolUses.map((use) => {
      const outcome = runPricingTool(master, use.name, use.input);
      if (outcome.kind === "quote" && outcome.quote.ok) onQuote(outcome.quote);
      return {
        type: "tool_result",
        tool_use_id: use.id,
        content: outcome.content,
        ...(outcome.kind === "error" || (outcome.kind === "quote" && !outcome.quote.ok)
          ? { is_error: true }
          : {}),
      };
    });
    messages.push({ role: "user", content: results });
    onText("\n\n");
  }
  return "too_many_tools";
}
