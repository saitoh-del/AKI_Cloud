import type { Chunk, SearchHit } from "./types";

const k1 = 1.2;
const b = 0.75;

export function tokenize(text: string): string[] {
  const runs = text.normalize("NFKC").toLowerCase().match(
    /[a-z0-9]+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+/gu,
  ) ?? [];
  const tokens: string[] = [];

  for (const run of runs) {
    if (/^[a-z0-9]/.test(run)) {
      tokens.push(run);
      continue;
    }

    const chars = Array.from(run);
    if (chars.length === 1) tokens.push(run);
    for (let i = 1; i < chars.length; i++) {
      tokens.push(chars[i - 1] + chars[i]);
    }
  }

  return tokens;
}

export function searchChunks(query: string, chunks: Chunk[], limit = 5): SearchHit[] {
  const queryTerms = new Set(tokenize(query));
  if (!queryTerms.size || !chunks.length || !(limit > 0)) return [];

  const documentFrequencies = new Map<string, number>();
  let totalLength = 0;

  const documents = chunks.map((chunk) => {
    const tokens = tokenize(chunk.text);
    totalLength += tokens.length;

    const frequencies = new Map<string, number>();
    for (const token of tokens) {
      if (queryTerms.has(token)) {
        frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
      }
    }
    for (const term of frequencies.keys()) {
      documentFrequencies.set(term, (documentFrequencies.get(term) ?? 0) + 1);
    }

    return { chunk, length: tokens.length, frequencies };
  });

  if (totalLength === 0) return [];
  const averageLength = totalLength / chunks.length;
  const inverseDocumentFrequencies = new Map<string, number>();
  for (const [term, frequency] of documentFrequencies) {
    inverseDocumentFrequencies.set(
      term,
      Math.log1p((chunks.length - frequency + 0.5) / (frequency + 0.5)),
    );
  }

  const hits: SearchHit[] = [];
  for (const { chunk, length, frequencies } of documents) {
    const lengthNormalization = k1 * (1 - b + b * length / averageLength);
    let score = 0;
    for (const [term, frequency] of frequencies) {
      const idf = inverseDocumentFrequencies.get(term) ?? 0;
      score += idf * frequency * (k1 + 1) / (frequency + lengthNormalization);
    }
    if (score > 0) hits.push({ chunk, score });
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
