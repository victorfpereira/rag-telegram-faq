/** Trecho de Markdown pronto para embedding / retrieve. */
export interface KnowledgeChunk {
  id: string;
  sourceFile: string;
  heading: string;
  content: string;
}

/** Chunk com vetor de embedding (pode estar vazio se Ollama falhou). */
export interface EmbeddedChunk extends KnowledgeChunk {
  embedding: number[];
}

export type IngestionStatus =
  'idle' | 'ready' | 'skipped' | 'partial' | 'failed';

/** Snapshot persistido do índice local. */
export interface KnowledgeIndex {
  version: 1;
  model: string;
  createdAt: string;
  status: IngestionStatus;
  chunks: EmbeddedChunk[];
}

export interface IngestionResult {
  status: IngestionStatus;
  filesRead: number;
  chunksTotal: number;
  chunksEmbedded: number;
  indexPath: string;
  message: string;
}
