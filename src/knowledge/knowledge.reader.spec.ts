import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readMarkdownDocuments } from './knowledge.reader';

describe('readMarkdownDocuments', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'knowledge-reader-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('lê apenas .md ordenados e ignora outros arquivos', async () => {
    await writeFile(join(dir, 'produtos.md'), '# Produtos\n', 'utf8');
    await writeFile(join(dir, 'horarios.md'), '# Horários\n', 'utf8');
    await writeFile(join(dir, 'readme.txt'), 'ignore', 'utf8');

    const docs = await readMarkdownDocuments(dir);

    expect(docs.map((d) => d.sourceFile)).toEqual([
      'horarios.md',
      'produtos.md',
    ]);
    expect(docs[0].content).toContain('Horários');
  });

  it('retorna lista vazia quando não há markdown', async () => {
    await writeFile(join(dir, 'notes.txt'), 'x', 'utf8');
    await expect(readMarkdownDocuments(dir)).resolves.toEqual([]);
  });
});
