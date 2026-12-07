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
 * Monta o prompt restrito à base: histórico opcional + contexto + pergunta.
 */
export function buildRagPrompt(
  question: string,
  sources: RetrievedChunk[],
  history: readonly ConversationTurn[] = [],
): string {
  const contextBlocks = sources.map((item, index) => {
    const { sourceFile, heading, content } = item.chunk;
    return [
      `[Trecho ${index + 1}] fonte=${sourceFile} | seção=${heading}`,
      content.trim(),
    ].join('\n');
  });

  const historyBlock = formatHistoryForPrompt(history);
  const sections = [
    'Você é o assistente de FAQ da Acme Demo.',
    'Responda em português, de forma objetiva, usando APENAS os trechos abaixo.',
    'Se a resposta não estiver nos trechos, diga que não sabe.',
    'Não invente políticas, preços ou horários fora do contexto.',
    'Use o histórico só para resolver referências (ex.: “isso”, “e o preço?”); a fonte da verdade é o contexto.',
    '',
  ];

  if (historyBlock.length > 0) {
    sections.push('### Histórico recente', historyBlock, '');
  }

  sections.push(
    '### Contexto',
    contextBlocks.join('\n\n'),
    '',
    '### Pergunta',
    question.trim(),
    '',
    '### Resposta',
  );

  return sections.join('\n');
}

/**
 * Anexa citação explícita de arquivo/seção (fonte garantida, mesmo com LLM leve).
 */
export function formatAnswerWithSources(
  answer: string,
  sources: RetrievedChunk[],
): string {
  const trimmed = answer.trim();
  if (sources.length === 0) {
    return trimmed;
  }

  const citations = sources.map((item) => {
    const { sourceFile, heading } = item.chunk;
    return `- ${sourceFile} › ${heading}`;
  });

  return [trimmed, '', 'Fontes:', ...citations].join('\n');
}
