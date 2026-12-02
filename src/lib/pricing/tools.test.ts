import { describe, expect, it } from "vitest";
import { loadPriceMaster } from "./master";
import { pricingTools, runPricingTool } from "./tools";

const master = loadPriceMaster();

describe("pricingTools", () => {
  it("lists the plan and option ids from the price master as enums", () => {
    const quoteTool = pricingTools(master).find((t) => t.name === "calculate_quote");
    const props = (quoteTool?.input_schema as { properties: Record<string, { enum?: string[]; items?: { enum: string[] } }> }).properties;
    expect(props.plan_id.enum).toEqual(master.plans.map((p) => p.id));
    expect(props.option_ids.items?.enum).toEqual(master.options.map((o) => o.id));
  });
});

describe("runPricingTool", () => {
  it("returns the price list with the placeholder note", () => {
    const out = runPricingTool(master, "get_price_list", {});
    expect(out.kind).toBe("price_list");
    const body = JSON.parse(out.content);
    expect(body.plans).toHaveLength(master.plans.length);
    expect(body.note).toContain("仮データ");
  });

  it("calculates a quote from the tool input", () => {
    const out = runPricingTool(master, "calculate_quote", {
      plan_id: "clinic-light",
      units: 3,
      option_ids: [],
      contract_months: 12,
    });
    expect(out.kind).toBe("quote");
    if (out.kind !== "quote" || !out.quote.ok) throw new Error("expected a quote");
    // 基本 20,000 + (3 - 2) × 5,000 = 25,000円/月(税抜)
    expect(out.quote.monthlySubtotal).toBe(25000);
    expect(out.quote.monthlyTotalInclTax).toBe(27500);
    // 初期費用 100,000円 − 導入キャンペーン 10% = 90,000円 + 税 = 99,000円
    expect(out.quote.initialTotalInclTax).toBe(99000);
  });

  it("returns errors for an invalid quote instead of a price", () => {
    const out = runPricingTool(master, "calculate_quote", {
      plan_id: "hospital",
      units: 5,
      option_ids: [],
      contract_months: 12,
    });
    if (out.kind !== "quote") throw new Error("expected quote outcome");
    expect(out.quote.ok).toBe(false);
  });

  it("rejects unknown tools", () => {
    expect(runPricingTool(master, "make_up_price", {}).kind).toBe("error");
  });
});
