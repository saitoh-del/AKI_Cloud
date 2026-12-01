import { describe, it, expect } from "vitest";
import { searchChunks, tokenize } from "./search";
import type { Chunk } from "./types";

const chunks: Chunk[] = [
  "導入事例では営業チームの作業時間を削減しました。",
  "年間契約の価格と支払い条件を記載しています。",
  "Support includes a dedicated account manager.",
  "Account management services vary by plan.",
].map((text, index) => ({
  id: String(index),
  docId: "sales",
  docName: "Sales",
  index,
  text,
}));

describe("tokenize", () => {
  it("normalizes full-width words and generates Japanese character bigrams", () => {
    expect(tokenize("ＳＡＬＥＳ１２ 契約書 ｻﾎﾟｰﾄ 円"))
      .toEqual(["sales12", "契約", "約書", "サポ", "ポー", "ート", "円"]);
  });
});

describe("searchChunks", () => {
  it("finds the relevant Japanese chunk among several", () => {
    const hits = searchChunks("年間契約", chunks);
    expect(hits.map(({ chunk }) => chunk.id)).toEqual(["1"]);
    expect(hits[0].score).toBeGreaterThan(0);
  });

  it("ranks English whole-word matches and honors the limit", () => {
    const hits = searchChunks("ACCOUNT MANAGER", chunks);
    expect(hits.map(({ chunk }) => chunk.id)).toEqual(["2", "3"]);
    expect(hits[0].score).toBeGreaterThan(hits[1].score);
    expect(searchChunks("ACCOUNT MANAGER", chunks, 1)).toEqual(hits.slice(0, 1));
    expect(searchChunks("manage", chunks)).toEqual([]);
  });

  it("returns no hits for an empty query", () => {
    expect(searchChunks("", chunks)).toEqual([]);
    expect(searchChunks(" \n!? ", chunks)).toEqual([]);
  });
});
