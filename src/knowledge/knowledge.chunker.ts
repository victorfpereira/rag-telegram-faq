import { createHash } from 'node:crypto';
import type { KnowledgeChunk } from './knowledge.types';

/**
 * Divide Markdown em chunks por seção `##` (e o preâmbulo antes do primeiro `##`).
 * Função pura — sem I/O — para facilitar testes unitários.
 */
export function chunkMarkdown(
  sourceFile: string,
  markdown: string,
): KnowledgeChunk[] {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (normalized.length === 0) {
    return [];
  }

  const sections = splitByHeading(normalized);
  const chunks: KnowledgeChunk[] = [];

  for (const section of sections) {
    const content = section.body.trim();
    if (content.length === 0) {
      continue;
    }

    const heading = section.heading.trim() || basenameWithoutExt(sourceFile);
    const id = buildChunkId(sourceFile, heading, content);

    chunks.push({
      id,
      sourceFile,
      heading,
      content: `${heading}\n\n${content}`,
    });
  }

  return chunks;
}

interface MarkdownSection {
  heading: string;
  body: string;
}

function splitByHeading(markdown: string): MarkdownSection[] {
  const lines = markdown.split('\n');
  const sections: MarkdownSection[] = [];
  let currentHeading = '';
  let bodyLines: string[] = [];

  const flush = (): void => {
    if (bodyLines.length === 0 && currentHeading.length === 0) {
      return;
    }
    sections.push({
      heading: currentHeading,
      body: bodyLines.join('\n'),
    });
    bodyLines = [];
  };

  for (const line of lines) {
    const match = /^##\s+(.+)$/.exec(line);
    if (match) {
      flush();
      currentHeading = match[1].trim();
      continue;
    }

    // Título `#` vira heading só se ainda não temos um `##` (preâmbulo).
    const h1 = /^#\s+(.+)$/.exec(line);
    if (h1 && currentHeading.length === 0 && bodyLines.length === 0) {
      currentHeading = h1[1].trim();
      continue;
    }

    bodyLines.push(line);
  }

  flush();
  return sections;
}

function basenameWithoutExt(sourceFile: string): string {
  const base = sourceFile.split(/[/\\]/).pop() ?? sourceFile;
  return base.replace(/\.md$/i, '');
}

function buildChunkId(
  sourceFile: string,
  heading: string,
  content: string,
): string {
  const hash = createHash('sha256')
    .update(`${sourceFile}\0${heading}\0${content}`)
    .digest('hex')
    .slice(0, 12);
  return `${basenameWithoutExt(sourceFile)}:${hash}`;
}
