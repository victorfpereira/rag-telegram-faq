import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { KnowledgeIndex } from './knowledge.types';

/**
 * Persistência simples do índice em JSON (arquivo local).
 * Sem SQLite neste passo — ver docs/passo-02-ingestao-knowledge.md.
 */
export class KnowledgeStore {
  constructor(private readonly indexPath: string) {}

  getIndexPath(): string {
    return this.indexPath;
  }

  async load(): Promise<KnowledgeIndex | null> {
    try {
      const raw = await readFile(this.indexPath, 'utf8');
      const parsed = JSON.parse(raw) as KnowledgeIndex;
      if (parsed.version !== 1 || !Array.isArray(parsed.chunks)) {
        return null;
      }
      return parsed;
    } catch (err: unknown) {
      if (isNotFound(err)) {
        return null;
      }
      throw err;
    }
  }

  async save(index: KnowledgeIndex): Promise<void> {
    await mkdir(dirname(this.indexPath), { recursive: true });
    const payload = `${JSON.stringify(index, null, 2)}\n`;
    await writeFile(this.indexPath, payload, 'utf8');
  }
}

function isNotFound(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    err.code === 'ENOENT'
  );
}
