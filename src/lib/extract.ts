import { extractText, getDocumentProxy } from "unpdf";

export const SUPPORTED_EXTENSIONS = [".pdf", ".txt", ".md", ".csv"] as const;

/** アップロードされたファイルからテキストを取り出す */
export async function extractTextFromFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) {
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    const { text } = await extractText(pdf, { mergePages: true });
    return text;
  }
  if (SUPPORTED_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return await file.text();
  }
  throw new Error(
    `未対応のファイル形式です(対応: ${SUPPORTED_EXTENSIONS.join(", ")})`,
  );
}
