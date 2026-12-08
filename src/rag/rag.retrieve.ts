import type { EmbeddedChunk } from '../knowledge/knowledge.types';
import { cosineSimilarity } from './rag.similarity';
import type { RetrievedChunk } from './rag.types';

export interface RetrieveOptions {
  topK: number;
  minScore: number;
  /**
   * Mantém só chunks com score ≥ bestScore * scoreRatio.
   * Reduz ruído quando o top-1 é bom e os demais estão bem abaixo
   * (ex.: politica.md “colando” no top-3 de uma pergunta de preço).
   * `1` = sem corte relativo; padrão típico do lab: `0.95`.
   */
  scoreRatio?: number;
}

/**
 * Busca os chunks mais similares ao vetor da pergunta (cosseno).
 * Ignora chunks sem embedding; aplica limiar mínimo, top-k e corte relativo.
 */
export function retrieveTopK(
  queryEmbedding: number[],
  chunks: EmbeddedChunk[],
  options: RetrieveOptions,
): RetrievedChunk[] {
  const { topK, minScore } = options;
  const scoreRatio = options.scoreRatio ?? 1;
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
  const top = scored.slice(0, topK);
  return applyScoreRatio(top, scoreRatio);
}

/**
 * Filtra o ranking já ordenado: descarta “quase-vizinhos” fracos do melhor hit.
 */
export function applyScoreRatio(
  ranked: RetrievedChunk[],
  scoreRatio: number,
): RetrievedChunk[] {
  if (ranked.length === 0) {
    return [];
  }
  if (!Number.isFinite(scoreRatio) || scoreRatio <= 0 || scoreRatio >= 1) {
    return ranked;
  }

  const bestScore = ranked[0].score;
  const floor = bestScore * scoreRatio;
  return ranked.filter((item) => item.score >= floor);
}
