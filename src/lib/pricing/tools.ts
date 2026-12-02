import type Anthropic from "@anthropic-ai/sdk";
import { calculateQuote } from "./calculate";
import type { PriceMaster, QuoteResult } from "./types";

/**
 * AI が価格を答えるときに使うツール。
 * 金額はすべて価格表と計算プログラムから出し、AI 自身には計算させない。
 */
export function pricingTools(master: PriceMaster): Anthropic.Beta.BetaTool[] {
  const planIds = master.plans.map((p) => p.id);
  const optionIds = master.options.map((o) => o.id);
  return [
    {
      name: "get_price_list",
      description:
        "電子カルテの料金プラン、オプション、割引条件の一覧を価格表から取得する。プランやオプションの種類・料金・単位を説明するときや、見積もりの条件を聞き取る前に使う。",
      strict: true,
      input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    },
    {
      name: "calculate_quote",
      description:
        "価格表に基づいて見積もり金額(初期費用・月額・契約期間の総額、税込)を計算する。お客様に金額を伝えるときは必ずこのツールを使い、その結果の金額だけを伝える。プランID・数量・オプションIDは get_price_list の結果から選ぶ。",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          plan_id: { type: "string", enum: planIds, description: "プランID" },
          units: { type: "integer", description: "数量(プランの単位。ユーザー数や病床数)" },
          option_ids: {
            type: "array",
            items: { type: "string", enum: optionIds },
            description: "付けるオプションのID。なければ空の配列",
          },
          contract_months: { type: "integer", description: "契約月数。お客様の指定がなければ 12" },
        },
        required: ["plan_id", "units", "option_ids", "contract_months"],
        additionalProperties: false,
      },
    },
  ];
}

export type PricingToolOutcome =
  | { kind: "price_list"; content: string }
  | { kind: "quote"; content: string; quote: QuoteResult }
  | { kind: "error"; content: string };

function priceList(master: PriceMaster) {
  return {
    version: master.version,
    isPlaceholder: master.isPlaceholder,
    taxRate: master.taxRate,
    note: master.isPlaceholder
      ? "この価格表は仮データです。お客様に金額を提示しないでください。"
      : undefined,
    plans: master.plans.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      unitName: p.unitName,
      initialFee: p.initialFee,
      monthlyBase: p.monthlyBase,
      includedUnits: p.includedUnits,
      unitMonthlyPriceAboveIncluded: p.unitMonthlyPrice,
      minUnits: p.minUnits,
      maxUnits: p.maxUnits,
    })),
    options: master.options,
    discounts: master.discounts,
    pricesAre: "税抜・円",
  };
}

export function runPricingTool(
  master: PriceMaster,
  name: string,
  input: unknown,
): PricingToolOutcome {
  if (name === "get_price_list") {
    return { kind: "price_list", content: JSON.stringify(priceList(master)) };
  }
  if (name === "calculate_quote") {
    const i = (input ?? {}) as Record<string, unknown>;
    const quote = calculateQuote(master, {
      planId: String(i.plan_id ?? ""),
      units: i.units as number,
      optionIds: Array.isArray(i.option_ids) ? i.option_ids.map(String) : [],
      contractMonths: i.contract_months as number,
    });
    return { kind: "quote", content: JSON.stringify(quote), quote };
  }
  return { kind: "error", content: `不明なツールです: ${name}` };
}
