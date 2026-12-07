import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { KnowledgeStore } from './knowledge.store';
import type { KnowledgeIndex } from './knowledge.types';

describe('KnowledgeStore', () => {
  let dir: string;
  let store: KnowledgeStore;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'knowledge-store-'));
    store = new KnowledgeStore(join(dir, 'nested', 'index.json'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('retorna null quando o arquivo não existe', async () => {
    await expect(store.load()).resolves.toBeNull();
  });

  it('persiste e recarrega o índice', async () => {
    const index: KnowledgeIndex = {
      version: 1,
      model: 'nomic-embed-text',
      createdAt: '2026-12-07T00:00:00.000Z',
      status: 'ready',
      chunks: [
        {
          id: 'a:1',
          sourceFile: 'a.md',
          heading: 'A',
          content: 'A\n\ntexto',
          embedding: [0.1, 0.2],
        },
      ],
    };

    await store.save(index);
    await expect(store.load()).resolves.toEqual(index);
  });
});
