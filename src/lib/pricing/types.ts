export interface PriceMaster {
  version: string;
  currency: "JPY";
  taxRate: number;
  isPlaceholder: boolean;
  plans: Plan[];
  options: Option[];
  discounts: Discount[];
}

export interface Plan {
  id: string;
  name: string;
  description: string;
  initialFee: number;
  monthlyBase: number;
  unitName: string;
  unitMonthlyPrice: number;
  includedUnits: number;
  minUnits: number;
  maxUnits?: number;
}

export interface Option {
  id: string;
  name: string;
  description: string;
  initialFee: number;
  monthlyPrice: number;
  perUnit: boolean;
  availableForPlans?: string[];
}

export interface Discount {
  id: string;
  name: string;
  kind: "monthlyPercent" | "initialPercent";
  percent: number;
  condition: {
    minUnits?: number;
    minContractMonths?: number;
    planIds?: string[];
  };
}

export interface QuoteInput {
  planId: string;
  units: number;
  optionIds?: string[];
  contractMonths?: number;
}

export interface QuoteLine {
  label: string;
  initial: number;
  monthly: number;
  note?: string;
}

export type QuoteResult =
  | {
      ok: true;
      masterVersion: string;
      isPlaceholder: boolean;
      plan: { id: string; name: string };
      units: number;
      unitName: string;
      contractMonths: number;
      lines: QuoteLine[];
      discounts: { name: string; kind: Discount["kind"]; percent: number; amount: number }[];
      initialSubtotal: number;
      monthlySubtotal: number;
      initialDiscount: number;
      monthlyDiscount: number;
      initialTotalExTax: number;
      monthlyTotalExTax: number;
      tax: { initial: number; monthly: number };
      initialTotalInclTax: number;
      monthlyTotalInclTax: number;
      contractTotalInclTax: number;
      warnings: string[];
    }
  | { ok: false; errors: string[] };
