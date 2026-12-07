import type { EmbeddedChunk } from '../knowledge/knowledge.types';
import { cosineSimilarity } from './rag.similarity';
import type { RetrievedChunk } from './rag.types';

export interface RetrieveOptions {
  topK: number;
  minScore: number;
}

/**
 * Busca os chunks mais similares ao vetor da pergunta (cosseno).
 * Ignora chunks sem embedding; aplica limiar mínimo e top-k.
 */
export function retrieveTopK(
  queryEmbedding: number[],
  chunks: EmbeddedChunk[],
  options: RetrieveOptions,
): RetrievedChunk[] {
  const { topK, minScore } = options;
  if (topK <= 0 || queryEmbedding.length === 0) {
    return [];
  }

  const scored: RetrievedChunk[] = [];

  for (const chunk of chunks) {
    if (chunk.embedding.length === 0) {
      continue;
    }
    const score = cosineSimilarity(queryEmbedding, chunk.embedding);
    if (score >= minScore) {
      scored.push({ chunk, score });
    }
  }

  scored.sort((left, right) => right.score - left.score);
  return scored.slice(0, topK);
}
