import type { Discount, PriceMaster, QuoteInput, QuoteLine, QuoteResult } from "./types";

const placeholderWarning =
  "この価格は仮のデータです。正式な価格表に差し替えるまで、お客様に提示しないでください。";

function isInteger(value: unknown, minimum: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum;
}

export function calculateQuote(master: PriceMaster, input: QuoteInput): QuoteResult {
  const { planId, units, optionIds = [], contractMonths = 12 } = input;
  const errors: string[] = [];
  const plan = master.plans.find(({ id }) => id === planId);

  if (!plan) errors.push(`プラン「${planId}」が見つかりません。`);
  if (!isInteger(units, 1)) {
    errors.push("数量は正の整数で指定してください。");
  } else if (plan) {
    if (units < plan.minUnits) errors.push(`数量は${plan.minUnits}${plan.unitName}以上で指定してください。`);
    if (plan.maxUnits !== undefined && units > plan.maxUnits) {
      errors.push(`数量は${plan.maxUnits}${plan.unitName}以下で指定してください。`);
    }
  }
  if (!isInteger(contractMonths, 1)) errors.push("契約月数は正の整数で指定してください。");

  const lines: QuoteLine[] = [];
  const seenOptions = new Set<string>();
  for (const id of optionIds) {
    if (seenOptions.has(id)) {
      errors.push(`オプション「${id}」が重複しています。`);
      continue;
    }
    seenOptions.add(id);
    const option = master.options.find((candidate) => candidate.id === id);
    if (!option) {
      errors.push(`オプション「${id}」が見つかりません。`);
    } else if (plan && option.availableForPlans && !option.availableForPlans.includes(planId)) {
      errors.push(`オプション「${option.name}」はプラン「${plan.name}」では利用できません。`);
    } else {
      lines.push({
        label: option.name,
        initial: option.initialFee,
        monthly: option.monthlyPrice * (option.perUnit ? units : 1),
      });
    }
  }
  if (!plan || errors.length) return { ok: false, errors };

  lines.unshift({
    label: plan.name,
    initial: plan.initialFee,
    monthly: plan.monthlyBase + Math.max(0, units - plan.includedUnits) * plan.unitMonthlyPrice,
  });

  const initialSubtotal = lines.reduce((sum, line) => sum + line.initial, 0);
  const monthlySubtotal = lines.reduce((sum, line) => sum + line.monthly, 0);
  const appliedPercent: Record<Discount["kind"], number> = { initialPercent: 0, monthlyPercent: 0 };
  const discounts = [];

  for (const { name, kind, percent, condition } of master.discounts) {
    if (
      units < (condition.minUnits ?? 0) ||
      contractMonths < (condition.minContractMonths ?? 0) ||
      (condition.planIds && !condition.planIds.includes(planId))
    ) continue;

    const subtotal = kind === "initialPercent" ? initialSubtotal : monthlySubtotal;
    const previousPercent = appliedPercent[kind];
    const nextPercent = Math.min(30, previousPercent + percent);
    appliedPercent[kind] = nextPercent;
    // Attribute each discount the increase in the rounded total in price-master order.
    discounts.push({
      name,
      kind,
      percent: nextPercent - previousPercent,
      amount: Math.floor(subtotal * nextPercent / 100) - Math.floor(subtotal * previousPercent / 100),
    });
  }

  const initialDiscount = Math.floor(initialSubtotal * appliedPercent.initialPercent / 100);
  const monthlyDiscount = Math.floor(monthlySubtotal * appliedPercent.monthlyPercent / 100);
  const initialTotalExTax = initialSubtotal - initialDiscount;
  const monthlyTotalExTax = monthlySubtotal - monthlyDiscount;
  const tax = {
    initial: Math.floor(initialTotalExTax * master.taxRate),
    monthly: Math.floor(monthlyTotalExTax * master.taxRate),
  };
  const initialTotalInclTax = initialTotalExTax + tax.initial;
  const monthlyTotalInclTax = monthlyTotalExTax + tax.monthly;

  return {
    ok: true,
    masterVersion: master.version,
    isPlaceholder: master.isPlaceholder,
    plan: { id: plan.id, name: plan.name },
    units,
    unitName: plan.unitName,
    contractMonths,
    lines,
    discounts,
    initialSubtotal,
    monthlySubtotal,
    initialDiscount,
    monthlyDiscount,
    initialTotalExTax,
    monthlyTotalExTax,
    tax,
    initialTotalInclTax,
    monthlyTotalInclTax,
    contractTotalInclTax: initialTotalInclTax + monthlyTotalInclTax * contractMonths,
    warnings: master.isPlaceholder ? [placeholderWarning] : [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function inRange(value: unknown, maximum: number): boolean {
  return typeof value === "number" && value >= 0 && value <= maximum;
}

export function validatePriceMaster(master: unknown): string[] {
  if (!isRecord(master)) return ["価格表はオブジェクトで指定してください。"];

  const errors: string[] = [];
  const requireField = (valid: boolean, field: string, requirement: string) => {
    if (!valid) errors.push(`${field}は${requirement}で指定してください。`);
  };

  requireField(typeof master.version === "string" && master.version.trim() !== "", "価格表のバージョン", "空でない文字列");
  requireField(master.currency === "JPY", "通貨", "JPY");
  requireField(inRange(master.taxRate, 1), "税率", "0以上1以下の数値");
  requireField(typeof master.isPlaceholder === "boolean", "仮データフラグ", "真偽値");

  function validateEntries(value: unknown, label: string, validate: (entry: Record<string, unknown>, path: string) => void) {
    const ids = new Set<string>();
    if (!Array.isArray(value)) {
      requireField(false, label, "配列");
      return ids;
    }
    value.forEach((entry: unknown, index) => {
      const path = `${label}[${index + 1}]`;
      if (!isRecord(entry)) {
        requireField(false, path, "オブジェクト");
        return;
      }
      if (typeof entry.id !== "string" || entry.id.trim() === "") {
        requireField(false, `${path}のID`, "空でない文字列");
      } else {
        if (ids.has(entry.id)) errors.push(`${path}のID「${entry.id}」が重複しています。`);
        ids.add(entry.id);
      }
      requireField(typeof entry.name === "string" && entry.name.trim() !== "", `${path}の名称`, "空でない文字列");
      validate(entry, path);
    });
    return ids;
  }

  function validatePlanReferences(value: unknown, label: string) {
    if (value === undefined) return;
    if (!Array.isArray(value)) {
      requireField(false, label, "プランIDの配列");
      return;
    }
    for (const id of value) {
      if (typeof id !== "string" || !planIds.has(id)) {
        errors.push(`${label}に無効なプランIDが含まれています。`);
      }
    }
  }

  const planIds = validateEntries(master.plans, "プラン", (plan, path) => {
    requireField(typeof plan.description === "string", `${path}の説明`, "文字列");
    requireField(typeof plan.unitName === "string" && plan.unitName.trim() !== "", `${path}の単位名`, "空でない文字列");
    requireField(isInteger(plan.initialFee, 0), `${path}の初期費用`, "0以上の整数");
    requireField(isInteger(plan.monthlyBase, 0), `${path}の月額基本料`, "0以上の整数");
    requireField(isInteger(plan.unitMonthlyPrice, 0), `${path}の追加単位月額`, "0以上の整数");
    requireField(isInteger(plan.includedUnits, 0), `${path}の基本料に含まれる数量`, "0以上の整数");
    requireField(isInteger(plan.minUnits, 1), `${path}の最小数量`, "正の整数");
    if (plan.maxUnits !== undefined) {
      requireField(isInteger(plan.maxUnits, isInteger(plan.minUnits, 1) ? plan.minUnits : 1), `${path}の最大数量`, "最小数量以上の整数");
    }
  });
  validateEntries(master.options, "オプション", (option, path) => {
    requireField(typeof option.description === "string", `${path}の説明`, "文字列");
    requireField(isInteger(option.initialFee, 0), `${path}の初期費用`, "0以上の整数");
    requireField(isInteger(option.monthlyPrice, 0), `${path}の月額料金`, "0以上の整数");
    requireField(typeof option.perUnit === "boolean", `${path}の単位別課金フラグ`, "真偽値");
    validatePlanReferences(option.availableForPlans, `${path}の利用可能プラン`);
  });
  validateEntries(master.discounts, "割引", (discount, path) => {
    requireField(discount.kind === "initialPercent" || discount.kind === "monthlyPercent", `${path}の種類`, "初期費用割引または月額割引");
    requireField(inRange(discount.percent, 100), `${path}の割引率`, "0以上100以下の数値");
    if (!isRecord(discount.condition)) {
      requireField(false, `${path}の適用条件`, "オブジェクト");
      return;
    }
    const { minUnits, minContractMonths, planIds: eligiblePlans } = discount.condition;
    requireField(minUnits === undefined || isInteger(minUnits, 0), `${path}の適用最小数量`, "0以上の整数");
    requireField(minContractMonths === undefined || isInteger(minContractMonths, 0), `${path}の適用最短契約月数`, "0以上の整数");
    validatePlanReferences(eligiblePlans, `${path}の適用プラン`);
  });

  return errors;
}
