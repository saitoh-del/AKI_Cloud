import { describe, it, expect } from "vitest";
import { chunkText } from "./chunk";

describe("chunkText", () => {
  it("respects the character cap and retains overlap", () => {
    const chunks = chunkText("あいうえおかきくけこさしすせそ", {
      maxChars: 7,
      overlap: 2,
    });

    expect(chunks).toEqual(["あいうえおかき", "かきくけこさし", "さしすせそ"]);
    expect(chunks.every((chunk) => chunk.length <= 7)).toBe(true);
  });

  it("returns a single normalized chunk for short text and none for whitespace", () => {
    expect(chunkText("  商品概要\r\n\r\n\r\n\r\n導入事例  ")).toEqual([
      "商品概要\n\n導入事例",
    ]);
    expect(chunkText(" \r\n\t ")).toEqual([]);
  });

  it("prefers paragraph breaks over sentence ends", () => {
    expect(chunkText("商品概要。\n\n導入事例。詳細情報。", { maxChars: 15, overlap: 0 }))
      .toEqual(["商品概要。", "導入事例。詳細情報。"]);
  });

  it("uses sentence and word boundaries where possible", () => {
    expect(chunkText("商品概要。導入事例。詳細情報。", { maxChars: 8, overlap: 0 }))
      .toEqual(["商品概要。", "導入事例。", "詳細情報。"]);
    expect(chunkText("Sales grew. Revenue rose", { maxChars: 14, overlap: 0 }))
      .toEqual(["Sales grew.", "Revenue rose"]);
    expect(chunkText("annual renewal pricing", { maxChars: 12, overlap: 0 }))
      .toEqual(["annual", "renewal", "pricing"]);
  });
});
