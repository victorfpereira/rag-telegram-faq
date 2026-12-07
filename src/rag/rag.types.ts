import type { EmbeddedChunk } from '../knowledge/knowledge.types';

/** Chunk recuperado com score de similaridade de cosseno. */
export interface RetrievedChunk {
  chunk: EmbeddedChunk;
  score: number;
}

export type RagAnswerKind = 'ok' | 'fallback' | 'unavailable';

/** Resultado do pipeline RAG (retrieve → prompt → chat). */
export interface RagAnswer {
  kind: RagAnswerKind;
  text: string;
  sources: RetrievedChunk[];
}
