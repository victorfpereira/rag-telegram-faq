import type { EmbeddedChunk } from '../knowledge/knowledge.types';
import { retrieveTopK } from './rag.retrieve';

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

  it('retorna vazio quando topK inválido ou query vazia', () => {
    expect(retrieveTopK([1, 0], chunks, { topK: 0, minScore: 0 })).toEqual([]);
    expect(retrieveTopK([], chunks, { topK: 3, minScore: 0 })).toEqual([]);
  });
});
