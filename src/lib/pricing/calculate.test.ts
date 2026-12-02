import { describe, expect, it } from "vitest";
import { calculateQuote, validatePriceMaster } from "./calculate";
import { loadPriceMaster } from "./master";
import priceMaster from "./price-master.json";
import type { PriceMaster, QuoteInput } from "./types";

const master: PriceMaster = {
  version: "テスト価格表",
  currency: "JPY",
  taxRate: 0.1,
  isPlaceholder: false,
  plans: [
    {
      id: "basic",
      name: "基本プラン",
      description: "",
      initialFee: 109,
      monthlyBase: 105,
      unitName: "ユーザー",
      unitMonthlyPrice: 17,
      includedUnits: 3,
      minUnits: 2,
      maxUnits: 10,
    },
  ],
  options: [
    { id: "support", name: "個別サポート", description: "", initialFee: 11, monthlyPrice: 7, perUnit: true },
    { id: "migration", name: "データ移行", description: "", initialFee: 51, monthlyPrice: 0, perUnit: false },
    { id: "restricted", name: "利用制限付き", description: "", initialFee: 0, monthlyPrice: 1, perUnit: false, availableForPlans: [] },
  ],
  discounts: [],
};
const input: QuoteInput = { planId: "basic", units: 2 };

describe("calculateQuote", () => {
  it("calculates the basic plan, rounds tax down, and totals a 12-month contract by default", () => {
    expect(calculateQuote(master, input)).toEqual({
      ok: true,
      masterVersion: "テスト価格表",
      isPlaceholder: false,
      plan: { id: "basic", name: "基本プラン" },
      units: 2,
      unitName: "ユーザー",
      contractMonths: 12,
      lines: [{ label: "基本プラン", initial: 109, monthly: 105 }],
      discounts: [],
      initialSubtotal: 109,
      monthlySubtotal: 105,
      initialDiscount: 0,
      monthlyDiscount: 0,
      initialTotalExTax: 109,
      monthlyTotalExTax: 105,
      tax: { initial: 10, monthly: 10 },
      initialTotalInclTax: 119,
      monthlyTotalInclTax: 115,
      contractTotalInclTax: 1499,
      warnings: [],
    });
  });

  it("charges excess units, a per-unit monthly option, and an initial-only option", () => {
    expect(calculateQuote(master, { ...input, units: 5, optionIds: ["support", "migration"], contractMonths: 6 })).toMatchObject({
      ok: true,
      lines: [
        { label: "基本プラン", initial: 109, monthly: 139 },
        { label: "個別サポート", initial: 11, monthly: 35 },
        { label: "データ移行", initial: 51, monthly: 0 },
      ],
      initialSubtotal: 171,
      monthlySubtotal: 174,
      contractTotalInclTax: 1334,
    });
  });

  it.each([
    { units: 3, contractMonths: 36, planId: "basic", monthlyDiscount: 0 },
    { units: 4, contractMonths: 35, planId: "basic", monthlyDiscount: 0 },
    { units: 4, contractMonths: 36, planId: "other", monthlyDiscount: 0 },
    { units: 4, contractMonths: 36, planId: "basic", monthlyDiscount: 6 },
  ])("checks each discount condition for $planId, $units units, $contractMonths months", ({
    units, contractMonths, planId, monthlyDiscount,
  }) => {
    const priced: PriceMaster = {
      ...master,
      plans: [...master.plans, { ...master.plans[0], id: "other" }],
      discounts: [
        { id: "term", name: "長期契約割引", kind: "monthlyPercent", percent: 5, condition: { minUnits: 4, minContractMonths: 36, planIds: ["basic"] } },
        { id: "campaign", name: "導入キャンペーン", kind: "initialPercent", percent: 10, condition: {} },
      ],
    };
    expect(calculateQuote(priced, { planId, units, contractMonths })).toMatchObject({
      ok: true, initialDiscount: 10, initialTotalExTax: 99, monthlyDiscount,
    });
  });

  it("caps each kind independently and reconciles the discount breakdown to rounded totals", () => {
    const priced: PriceMaster = {
      ...master,
      discounts: [
        { id: "first", name: "月額割引1", kind: "monthlyPercent", percent: 19, condition: {} },
        { id: "second", name: "月額割引2", kind: "monthlyPercent", percent: 20, condition: {} },
        { id: "third", name: "初期割引", kind: "initialPercent", percent: 40, condition: {} },
      ],
    };
    expect(calculateQuote(priced, input)).toMatchObject({
      ok: true,
      discounts: [
        { name: "月額割引1", kind: "monthlyPercent", percent: 19, amount: 19 },
        { name: "月額割引2", kind: "monthlyPercent", percent: 11, amount: 12 },
        { name: "初期割引", kind: "initialPercent", percent: 30, amount: 32 },
      ],
      initialDiscount: 32,
      monthlyDiscount: 31,
      tax: { initial: 7, monthly: 7 },
      contractTotalInclTax: 1056,
    });
  });

  it.each([
    [{ planId: "missing" }, "プラン「missing」が見つかりません。"],
    [{ units: 0 }, "数量は正の整数で指定してください。"],
    [{ units: 2.5 }, "数量は正の整数で指定してください。"],
    [{ units: 1 }, "数量は2ユーザー以上で指定してください。"],
    [{ units: 11 }, "数量は10ユーザー以下で指定してください。"],
    [{ optionIds: ["missing"] }, "オプション「missing」が見つかりません。"],
    [{ optionIds: ["restricted"] }, "オプション「利用制限付き」はプラン「基本プラン」では利用できません。"],
    [{ optionIds: ["support", "support"] }, "オプション「support」が重複しています。"],
    [{ contractMonths: -1 }, "契約月数は正の整数で指定してください。"],
    [{ contractMonths: 1.5 }, "契約月数は正の整数で指定してください。"],
  ] satisfies [Partial<QuoteInput>, string][])("rejects %j", (invalidInput, error) => {
    expect(calculateQuote(master, { ...input, ...invalidInput })).toEqual({ ok: false, errors: [error] });
  });

  it("warns when quoting from placeholder data", () => {
    expect(calculateQuote({ ...master, isPlaceholder: true }, input)).toMatchObject({
      ok: true,
      isPlaceholder: true,
      warnings: ["この価格は仮のデータです。正式な価格表に差し替えるまで、お客様に提示しないでください。"],
    });
  });
});

describe("validatePriceMaster", () => {
  it("validates and loads the bundled JSON", () => {
    expect(validatePriceMaster(priceMaster)).toEqual([]);
    expect(loadPriceMaster()).toEqual(priceMaster);
  });

  it.each([
    [null, "価格表はオブジェクトで指定してください。"],
    [{ ...master, version: undefined }, "価格表のバージョンは空でない文字列で指定してください。"],
    [{ ...master, taxRate: 1.1 }, "税率は0以上1以下の数値で指定してください。"],
    [{ ...master, taxRate: -0.1 }, "税率は0以上1以下の数値で指定してください。"],
    [{ ...master, plans: [{ ...master.plans[0], initialFee: -1 }] }, "プラン[1]の初期費用は0以上の整数で指定してください。"],
    [{ ...master, plans: [master.plans[0], master.plans[0]] }, "プラン[2]のID「basic」が重複しています。"],
    [{ ...master, options: [{ ...master.options[0], availableForPlans: ["missing"] }] }, "オプション[1]の利用可能プランに無効なプランIDが含まれています。"],
    [{ ...master, discounts: [{ id: "bad", name: "割引", kind: "monthlyPercent", percent: 101, condition: {} }] }, "割引[1]の割引率は0以上100以下の数値で指定してください。"],
    [{ ...master, discounts: [{ id: "bad", name: "割引", kind: "monthlyPercent", percent: -1, condition: {} }] }, "割引[1]の割引率は0以上100以下の数値で指定してください。"],
  ])("rejects structurally invalid master data", (invalidMaster, error) => {
    expect(validatePriceMaster(invalidMaster)).toEqual([error]);
  });
});
