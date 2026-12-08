import type { ConversationTurn } from '../session/session.types';
import { formatHistoryForPrompt } from '../session/session.history';
import type { RetrievedChunk } from './rag.types';

export const FALLBACK_MESSAGE =
  'Não encontrei essa informação na base de conhecimento da Acme Demo. ' +
  'Reformule a pergunta ou consulte os arquivos em knowledge/.';

export const UNAVAILABLE_MESSAGE =
  'Não consegui consultar a base agora (Ollama ou índice indisponível). ' +
  'Tente de novo quando o serviço de embeddings/chat estiver no ar.';

/**
 * Monta o prompt restrito à base: histórico opcional + contexto numerado + pergunta.
 * Pensado para modelos leves (1B): tabelas achatadas, few-shot curto, sem incentivar
 * "não sei" quando já há trechos recuperados pelo retrieve.
 */
export function buildRagPrompt(
  question: string,
  sources: RetrievedChunk[],
  history: readonly ConversationTurn[] = [],
): string {
  const contextBlocks = sources.map((item, index) => {
    const { sourceFile, heading, content } = item.chunk;
    const body = flattenMarkdownTables(content.trim());
    return [`### Trecho ${index + 1} (${sourceFile} › ${heading})`, body].join(
      '\n',
    );
  });

  const historyBlock = formatHistoryForPrompt(history);
  const sections = [
    'Você é o assistente de FAQ da Acme Demo.',
    'Responda em português, curto e objetivo.',
    'Abaixo há trechos da base de conhecimento já filtrados como relevantes.',
    'Extraia a resposta diretamente desses trechos.',
    'Não invente fatos. Não diga que não sabe se o dado estiver nos trechos.',
    'Use o histórico só para resolver referências (ex.: “isso”, “e o preço?”); a fonte da verdade é o contexto.',
    '',
    'Exemplo:',
    'Trecho: - Plano Plus (ACME-PLAN-PLUS): R$ 199/mês',
    'Pergunta: Qual o preço do plano plus?',
    'Resposta: O Plano Plus custa R$ 199/mês.',
    '',
  ];

  if (historyBlock.length > 0) {
    sections.push('### Histórico recente', historyBlock, '');
  }

  sections.push(
    ...contextBlocks,
    '',
    `Pergunta do usuário: ${question.trim()}`,
    'Resposta:',
  );

  return sections.join('\n');
}

/**
 * Anexa citação explícita de arquivo/seção.
 * Se o modelo abstiver (“não sei”), não lista fontes — evita a contradição
 * “Não sei.” + Fontes: produtos.md.
 */
export function formatAnswerWithSources(
  answer: string,
  sources: RetrievedChunk[],
): string {
  const trimmed = answer.trim();
  if (sources.length === 0 || looksLikeAbstention(trimmed)) {
    return trimmed;
  }

  const citations = sources.map((item) => {
    const { sourceFile, heading } = item.chunk;
    return `- ${sourceFile} › ${heading}`;
  });

  return [trimmed, '', 'Fontes:', ...citations].join('\n');
}

/**
 * Detecta abstenção típica de modelo leve (para omitir fontes enganosas).
 */
export function looksLikeAbstention(answer: string): boolean {
  const normalized = answer.trim().toLowerCase();
  if (normalized.length === 0) {
    return true;
  }

  return (
    /\bn[aã]o sei\b/.test(normalized) ||
    /\bn[aã]o encontrei\b/.test(normalized) ||
    /\bn[aã]o tenho (essa )?informa/.test(normalized) ||
    /\bsem informa[cç][aã]o\b/.test(normalized)
  );
}

/**
 * Converte tabelas Markdown em linhas `- Nome (SKU): preço — resumo`.
 * Modelos 1B leem mal `| col |`; a forma linear reduz “não sei” falso.
 */
export function flattenMarkdownTables(text: string): string {
  const lines = text.split('\n');
  const output: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const next = lines[index + 1] ?? '';
    const isHeader = /^\|.+\|$/.test(line.trim());
    const isSeparator = /^\|[\s:\-|]+\|$/.test(next.trim());

    if (isHeader && isSeparator) {
      const headers = splitTableRow(line);
      index += 2;

      while (index < lines.length && /^\|.+\|$/.test(lines[index].trim())) {
        const cells = splitTableRow(lines[index]);
        output.push(formatTableRow(headers, cells));
        index += 1;
      }
      continue;
    }

    output.push(line);
    index += 1;
  }

  return output.join('\n');
}

function splitTableRow(line: string): string[] {
  return line
    .split('|')
    .map((cell) => cell.trim())
    .filter((cell) => cell.length > 0);
}

function formatTableRow(headers: string[], cells: string[]): string {
  const nomeIdx = headers.findIndex((header) => /nome/i.test(header));
  const precoIdx = headers.findIndex((header) =>
    /preço|preco|price/i.test(header),
  );
  const skuIdx = headers.findIndex((header) => /sku/i.test(header));
  const resumoIdx = headers.findIndex((header) =>
    /resumo|descri/i.test(header),
  );

  if (nomeIdx >= 0 && precoIdx >= 0) {
    const nome = cells[nomeIdx] ?? '';
    const preco = cells[precoIdx] ?? '';
    const sku = skuIdx >= 0 && cells[skuIdx] ? ` (${cells[skuIdx]})` : '';
    const resumo =
      resumoIdx >= 0 && cells[resumoIdx] ? ` — ${cells[resumoIdx]}` : '';
    return `- ${nome}${sku}: ${preco}${resumo}`;
  }

  const pairs = headers.map((header, idx) => `${header}: ${cells[idx] ?? ''}`);
  return `- ${pairs.join(' | ')}`;
}
