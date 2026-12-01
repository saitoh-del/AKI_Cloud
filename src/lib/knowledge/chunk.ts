const asciiWordChar = /[A-Za-z0-9_]/;

export function chunkText(
  text: string,
  opts?: { maxChars?: number; overlap?: number },
): string[] {
  const maxChars = Math.max(1, Math.floor(opts?.maxChars ?? 800) || 800);
  const overlap = Math.max(0, Math.min(maxChars - 1, Math.floor(opts?.overlap ?? 100) || 0));
  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/\n(?:[^\S\n]*\n){2,}/g, "\n\n")
    .trim();

  const chunks: string[] = [];
  let start = 0;
  let previousEnd = 0;

  while (start < normalized.length) {
    const hardEnd = Math.min(start + maxChars, normalized.length);
    let end = hardEnd;

    if (hardEnd < normalized.length) {
      // Include the next character so sentence and word boundaries at the cap
      // can be checked against the original text.
      const window = normalized.slice(start, hardEnd + 1);
      const minimumEnd = Math.max(previousEnd, start);
      const boundaries = [
        /(?=\n[^\S\n]*\n)/g,
        /[。！？]|[.!?]+(?=\s|$)/g,
        /(?=\s)/g,
      ];

      for (const pattern of boundaries) {
        let preferredEnd = minimumEnd;
        for (const match of window.matchAll(pattern)) {
          const boundary = start + match.index + match[0].length;
          if (boundary > preferredEnd && boundary <= hardEnd) preferredEnd = boundary;
        }
        if (preferredEnd > minimumEnd) {
          end = preferredEnd;
          break;
        }
      }

      // Punctuation can separate ASCII words even without whitespace.
      if (end === hardEnd) {
        while (
          end > minimumEnd &&
          asciiWordChar.test(normalized.charAt(end - 1)) &&
          asciiWordChar.test(normalized.charAt(end))
        ) {
          end--;
        }
        if (end === minimumEnd) end = hardEnd;
      }
    }

    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end === normalized.length) break;

    let nextStart = Math.max(start + 1, end - overlap);
    if (overlap > 0) {
      const earliestStart = Math.max(start + 1, end - maxChars + 1);
      while (
        nextStart > earliestStart &&
        asciiWordChar.test(normalized.charAt(nextStart - 1)) &&
        asciiWordChar.test(normalized.charAt(nextStart))
      ) {
        nextStart--;
      }
    }

    previousEnd = end;
    start = nextStart;
    while (/\s/.test(normalized.charAt(start))) start++;
  }

  return chunks;
}
