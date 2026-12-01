import { addDocument, listDocuments } from "@/lib/knowledge/store";
import { extractTextFromFile } from "@/lib/extract";

export const maxDuration = 120;
const MAX_FILE_BYTES = 20 * 1024 * 1024;

export async function GET() {
  return Response.json({ documents: await listDocuments() });
}

export async function POST(request: Request) {
  const form = await request.formData();
  const category = String(form.get("category") ?? "その他");
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return Response.json({ error: "ファイルが選択されていません" }, { status: 400 });
  }

  const results: { name: string; ok: boolean; error?: string }[] = [];
  for (const file of files) {
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error("ファイルが大きすぎます(上限 20MB)");
      const text = (await extractTextFromFile(file)).trim();
      if (!text) throw new Error("文字を読み取れませんでした(画像だけの PDF は未対応です)");
      await addDocument({ name: file.name, category, text });
      results.push({ name: file.name, ok: true });
    } catch (err) {
      results.push({
        name: file.name,
        ok: false,
        error: err instanceof Error ? err.message : "読み込みに失敗しました",
      });
    }
  }
  return Response.json({ results });
}
