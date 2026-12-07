import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface KnowledgeDocument {
  sourceFile: string;
  absolutePath: string;
  content: string;
}

/**
 * Lê `*.md` de um diretório (não recursivo).
 * Sem dependência de Nest — fácil de testar com pasta temporária.
 */
export async function readMarkdownDocuments(
  knowledgeDir: string,
): Promise<KnowledgeDocument[]> {
  const entries = await readdir(knowledgeDir, { withFileTypes: true });
  const mdFiles = entries
    .filter(
      (entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.md'),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'pt'));

  const documents: KnowledgeDocument[] = [];

  for (const fileName of mdFiles) {
    const absolutePath = join(knowledgeDir, fileName);
    const content = await readFile(absolutePath, 'utf8');
    documents.push({
      sourceFile: fileName,
      absolutePath,
      content,
    });
  }

  return documents;
}
