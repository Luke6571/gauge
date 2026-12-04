export type NodeLevel = "field" | "topic" | "concept" | "detail";

export interface GraphNode {
  id: string;
  title: string;
  level: NodeLevel;
  parent_id: string | null;
  summary?: string | null;
  is_ghost?: boolean;
  created_at?: string;
}

export interface Note {
  id: string;
  node_id: string;
  content: unknown[];
  plain_text: string;
  updated_at?: string;
}

export interface StoredFile {
  id: string;
  node_id: string | null;
  note_id: string | null;
  bucket: "supabase" | "r2" | "b2";
  key: string;
  size: number;
  mime: string;
  original_name: string;
}
