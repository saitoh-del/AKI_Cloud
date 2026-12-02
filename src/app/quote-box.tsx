import type { QuoteResult } from "@/lib/pricing/types";

export type OkQuote = Extract<QuoteResult, { ok: true }>;

const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;

/** 計算プログラムが出した見積もり。AI の文章とは別に、計算結果そのものを表示する */
export default function QuoteBox({ quote }: { quote: OkQuote }) {
  return (
    <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4 text-sm">
      <p className="text-xs font-bold text-accent">
        見積もり計算の結果(価格表 {quote.masterVersion})
      </p>
      {quote.warnings.map((w, i) => (
        <p key={i} className="mt-2 rounded bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900">
          ⚠ {w}
        </p>
      ))}
      <p className="mt-2 text-neutral-700">
        {quote.plan.name} ・ {quote.units}
        {quote.unitName} ・ 契約 {quote.contractMonths}か月
      </p>
      <table className="mt-2 w-full text-left">
        <thead>
          <tr className="border-b border-neutral-300 text-xs text-neutral-500">
            <th className="py-1 font-normal">項目</th>
            <th className="py-1 text-right font-normal">初期費用</th>
            <th className="py-1 text-right font-normal">月額</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((l, i) => (
            <tr key={i} className="border-b border-neutral-200">
              <td className="py-1">{l.label}</td>
              <td className="py-1 text-right tabular-nums">{yen(l.initial)}</td>
              <td className="py-1 text-right tabular-nums">{yen(l.monthly)}</td>
            </tr>
          ))}
          {quote.discounts.map((d, i) => (
            <tr key={`d${i}`} className="border-b border-neutral-200 text-blue-800">
              <td className="py-1">
                {d.name}({d.percent}%引き)
              </td>
              <td className="py-1 text-right tabular-nums">
                {d.kind === "initialPercent" ? `−${yen(d.amount)}` : ""}
              </td>
              <td className="py-1 text-right tabular-nums">
                {d.kind === "monthlyPercent" ? `−${yen(d.amount)}` : ""}
              </td>
            </tr>
          ))}
          <tr className="border-b border-neutral-200">
            <td className="py-1">消費税</td>
            <td className="py-1 text-right tabular-nums">{yen(quote.tax.initial)}</td>
            <td className="py-1 text-right tabular-nums">{yen(quote.tax.monthly)}</td>
          </tr>
          <tr className="font-bold">
            <td className="py-1">合計(税込)</td>
            <td className="py-1 text-right tabular-nums">{yen(quote.initialTotalInclTax)}</td>
            <td className="py-1 text-right tabular-nums">{yen(quote.monthlyTotalInclTax)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-right font-bold">
        契約期間の総額(税込):{yen(quote.contractTotalInclTax)}
      </p>
    </div>
  );
}
