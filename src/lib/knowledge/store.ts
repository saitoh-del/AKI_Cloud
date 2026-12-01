import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { chunkText } from "./chunk";
import type { Chunk, KnowledgeDocument } from "./types";

/**
 * 資料をローカルの JSON ファイルに保存する簡易ストア(第1段階用)。
 * 本番ではデータベースに置き換える想定。
 */
const DATA_DIR = process.env.AI_SALES_DATA_DIR ?? path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "knowledge.json");

interface StoreData {
  documents: KnowledgeDocument[];
  chunks: Chunk[];
}

async function load(): Promise<StoreData> {
  try {
    const raw = await fs.readFile(STORE_FILE, "utf8");
    return JSON.parse(raw) as StoreData;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return { documents: [], chunks: [] };
    }
    throw err;
  }
}

async function save(data: StoreData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${STORE_FILE}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data), "utf8");
  await fs.rename(tmp, STORE_FILE);
}

// 同時書き込みで内容が壊れないよう、書き込みを1件ずつ順番に処理する
let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

export async function listDocuments(): Promise<KnowledgeDocument[]> {
  const data = await load();
  return [...data.documents].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function getAllChunks(): Promise<Chunk[]> {
  return (await load()).chunks;
}

export function addDocument(input: {
  name: string;
  category: string;
  text: string;
}): Promise<KnowledgeDocument> {
  return serialize(async () => {
    const data = await load();
    const doc: KnowledgeDocument = {
      id: randomUUID(),
      name: input.name,
      category: input.category,
      uploadedAt: new Date().toISOString(),
      charCount: input.text.length,
    };
    const chunks: Chunk[] = chunkText(input.text).map((text, index) => ({
      id: `${doc.id}:${index}`,
      docId: doc.id,
      docName: doc.name,
      index,
      text,
    }));
    data.documents.push(doc);
    data.chunks.push(...chunks);
    await save(data);
    return doc;
  });
}

export function deleteDocument(id: string): Promise<boolean> {
  return serialize(async () => {
    const data = await load();
    const before = data.documents.length;
    data.documents = data.documents.filter((d) => d.id !== id);
    data.chunks = data.chunks.filter((c) => c.docId !== id);
    if (data.documents.length === before) return false;
    await save(data);
    return true;
  });
}
