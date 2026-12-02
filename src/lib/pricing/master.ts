import { validatePriceMaster } from "./calculate";
import priceMaster from "./price-master.json";
import type { PriceMaster } from "./types";

export function loadPriceMaster(): PriceMaster {
  const errors = validatePriceMaster(priceMaster);
  if (errors.length) {
    throw new Error(["価格表に問題があります。", ...errors].join("\n"));
  }
  return priceMaster as PriceMaster;
}
