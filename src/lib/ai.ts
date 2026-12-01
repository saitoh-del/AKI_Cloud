import Anthropic from "@anthropic-ai/sdk";
import { MODES, type ModeId } from "./modes";
import type { SearchHit } from "./knowledge/types";

export const MODEL = "claude-opus-5-5";

const client = new Anthropic();

const BASE_SYSTEM = `あなたは「AI営業マン」です。社内の営業担当者を支える、経験豊富で誠実な営業アシスタントとして振る舞ってください。

# 基本方針
- 日本語で、営業担当がそのまま使える実務的な形で答える。
- 社内資料(<資料> タグで渡されます)に書かれている内容を最優先の根拠にする。資料を使った箇所には、文末に【出典: 資料名】を付ける。
- 資料にない価格・仕様・納期・契約条件・実績を作らない。分からないことは【要確認】と書き、誰に確認すべきかを添える。
- お客様に不利益になる約束、誇大な表現、他社を不当におとしめる表現は提案しない。
- 個人情報や機密情報は、目の前の業務に必要な範囲でのみ扱う。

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

/** 会話履歴の最後のユーザー発言に資料の抜粋を添えて Claude に送り、ストリームを返す */
export function streamSalesReply(args: {
  mode: ModeId;
  history: ChatTurn[];
  hits: SearchHit[];
}) {
  const { mode, history, hits } = args;
  const last = history[history.length - 1];
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.slice(0, -1).map((t) => ({ role: t.role, content: t.content })),
    {
      role: "user",
      content: `${formatContext(hits)}\n\n---\n\n${last.content}`,
    },
  ];

  return client.beta.messages.stream({
    model: MODEL,
    max_tokens: 64000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium" },
    cache_control: { type: "ephemeral" },
    system: [{ type: "text", text: systemPrompt(mode) }],
    messages,
  });
}
