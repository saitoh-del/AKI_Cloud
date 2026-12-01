"use client";

import { useCallback, useEffect, useState } from "react";
import type { KnowledgeDocument } from "@/lib/knowledge/types";

const CATEGORIES = ["商品・サービス資料", "価格表", "過去の提案書", "導入事例", "トラブル対応事例", "その他"];

async function fetchDocuments(): Promise<KnowledgeDocument[]> {
  const res = await fetch("/api/documents");
  const data = await res.json();
  return data.documents ?? [];
}

export default function DocumentsPage() {
  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [messages, setMessages] = useState<string[]>([]);

  const reload = useCallback(async () => {
    setDocs(await fetchDocuments());
  }, []);

  useEffect(() => {
    let alive = true;
    fetchDocuments().then((list) => {
      if (alive) setDocs(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  async function upload() {
    if (files.length === 0) return;
    setUploading(true);
    setMessages([]);
    const form = new FormData();
    form.append("category", category);
    files.forEach((f) => form.append("files", f));
    try {
      const res = await fetch("/api/documents", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setMessages([data.error ?? "アップロードに失敗しました"]);
      } else {
        setMessages(
          (data.results as { name: string; ok: boolean; error?: string }[]).map((r) =>
            r.ok ? `✅ ${r.name} を登録しました` : `❌ ${r.name}: ${r.error}`,
          ),
        );
        setFiles([]);
      }
    } catch {
      setMessages(["アップロードに失敗しました"]);
    } finally {
      setUploading(false);
      reload();
    }
  }

  async function remove(doc: KnowledgeDocument) {
    if (!confirm(`「${doc.name}」を削除しますか?`)) return;
    await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
    reload();
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-xl font-bold">社内資料</h1>
      <p className="mt-1 text-sm text-neutral-600">
        ここに登録した資料をもとに、AI営業マンが回答します。対応形式: PDF、テキスト(.txt / .md / .csv)
      </p>

      <section className="mt-5 rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="font-bold">資料を追加</h2>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded border border-neutral-300 px-2 py-1.5 text-sm"
          >
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            type="file"
            multiple
            accept=".pdf,.txt,.md,.csv"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            className="text-sm"
          />
          <button
            onClick={upload}
            disabled={uploading || files.length === 0}
            className="rounded-lg bg-accent px-4 py-1.5 text-sm font-bold text-white disabled:opacity-40"
          >
            {uploading ? "登録中…" : "登録する"}
          </button>
        </div>
        {messages.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm">
            {messages.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5 rounded-lg border border-neutral-200 bg-white">
        <h2 className="border-b border-neutral-200 px-4 py-3 font-bold">
          登録済みの資料({docs.length}件)
        </h2>
        {docs.length === 0 ? (
          <p className="px-4 py-6 text-sm text-neutral-500">まだ資料が登録されていません。</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                  {d.category}
                </span>
                <span className="flex-1 truncate font-medium">{d.name}</span>
                <span className="text-xs text-neutral-500">
                  {d.charCount.toLocaleString()}文字 ・{" "}
                  {new Date(d.uploadedAt).toLocaleDateString("ja-JP")}
                </span>
                <button
                  onClick={() => remove(d)}
                  className="text-xs text-red-600 hover:underline"
                >
                  削除
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
