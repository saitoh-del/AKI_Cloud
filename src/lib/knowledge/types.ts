/** アップロードされた資料1件 */
export interface KnowledgeDocument {
  id: string;
  name: string;
  /** 資料の種類(商品資料・提案書・事例など) */
  category: string;
  uploadedAt: string;
  charCount: number;
}

/** 検索用に分割した資料の断片 */
export interface Chunk {
  id: string;
  docId: string;
  docName: string;
  index: number;
  text: string;
}

export interface SearchHit {
  chunk: Chunk;
  score: number;
}
