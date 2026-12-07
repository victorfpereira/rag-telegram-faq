import type { EmbeddedChunk } from '../knowledge/knowledge.types';
import { applyScoreRatio, retrieveTopK } from './rag.retrieve';

function chunk(
  id: string,
  embedding: number[],
  sourceFile = 'faq.md',
  heading = 'Seção',
): EmbeddedChunk {
  return {
    id,
    sourceFile,
    heading,
    content: `conteúdo ${id}`,
    embedding,
  };
}

describe('retrieveTopK', () => {
  const chunks = [
    chunk('a', [1, 0, 0], 'a.md', 'A'),
    chunk('b', [0.9, 0.1, 0], 'b.md', 'B'),
    chunk('c', [0, 1, 0], 'c.md', 'C'),
    chunk('empty', []),
  ];

  it('retorna top-k ordenado por similaridade de cosseno', () => {
    const result = retrieveTopK([1, 0, 0], chunks, {
      topK: 2,
      minScore: 0,
    });

    expect(result.map((item) => item.chunk.id)).toEqual(['a', 'b']);
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it('aplica limiar mínimo e ignora embeddings vazios', () => {
    const result = retrieveTopK([1, 0, 0], chunks, {
      topK: 10,
      minScore: 0.999,
    });

    expect(result.map((item) => item.chunk.id)).toEqual(['a']);
    expect(result.every((item) => item.chunk.embedding.length > 0)).toBe(true);
  });

  it('aplica corte relativo ao melhor score (reduz ruído do top-k)', () => {
    // Simula: hit forte (~1.0) + vizinhos fracos (~0.7) como politica.md no bug do preço.
    const noisy = [
      chunk('produtos', [1, 0, 0], 'produtos.md', 'Linha Essencial'),
      chunk('cancel', [0.7, 0.7, 0], 'politica.md', 'Cancelamento'),
      chunk('priv', [0.65, 0.76, 0], 'politica.md', 'Privacidade'),
    ];

    const withoutRatio = retrieveTopK([1, 0, 0], noisy, {
      topK: 3,
      minScore: 0.35,
      scoreRatio: 1,
    });
    expect(withoutRatio).toHaveLength(3);

    const withRatio = retrieveTopK([1, 0, 0], noisy, {
      topK: 3,
      minScore: 0.35,
      scoreRatio: 0.95,
    });

    expect(withRatio.map((item) => item.chunk.id)).toEqual(['produtos']);
    expect(withRatio[0].score).toBeGreaterThan(0.99);
  });

  it('retorna vazio quando topK inválido ou query vazia', () => {
    expect(retrieveTopK([1, 0], chunks, { topK: 0, minScore: 0 })).toEqual([]);
    expect(retrieveTopK([], chunks, { topK: 3, minScore: 0 })).toEqual([]);
  });
});

describe('applyScoreRatio', () => {
  it('não filtra quando ratio é 1 ou inválido', () => {
    const ranked = [
      {
        score: 0.7,
        chunk: chunk('a', [1, 0]),
      },
      {
        score: 0.6,
        chunk: chunk('b', [0.9, 0.1]),
      },
    ];

    expect(applyScoreRatio(ranked, 1)).toHaveLength(2);
    expect(applyScoreRatio(ranked, 0)).toHaveLength(2);
  });
});
