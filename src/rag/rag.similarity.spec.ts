import { cosineSimilarity } from './rag.similarity';

describe('cosineSimilarity', () => {
  it('retorna 1 para vetores idênticos', () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1);
  });

  it('retorna 0 para vetores ortogonais', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
  });

  it('retorna 0 para dimensões diferentes ou vazios', () => {
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([], [1])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });

  it('é simétrica e sensível à direção', () => {
    const a = [1, 2, 3];
    const b = [2, 4, 6];
    const c = [-1, -2, -3];
    expect(cosineSimilarity(a, b)).toBeCloseTo(1);
    expect(cosineSimilarity(a, b)).toBeCloseTo(cosineSimilarity(b, a));
    expect(cosineSimilarity(a, c)).toBeCloseTo(-1);
  });
});
