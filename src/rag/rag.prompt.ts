import type { RetrievedChunk } from './rag.types';

export const FALLBACK_MESSAGE =
  'Não encontrei essa informação na base de conhecimento da Acme Demo. ' +
  'Reformule a pergunta ou consulte os arquivos em knowledge/.';

export const UNAVAILABLE_MESSAGE =
  'Não consegui consultar a base agora (Ollama ou índice indisponível). ' +
  'Tente de novo quando o serviço de embeddings/chat estiver no ar.';

/**
 * Monta o prompt restrito à base: contexto + pergunta + instruções de citação.
 */
export function buildRagPrompt(
  question: string,
  sources: RetrievedChunk[],
): string {
  const contextBlocks = sources.map((item, index) => {
    const { sourceFile, heading, content } = item.chunk;
    return [
      `[Trecho ${index + 1}] fonte=${sourceFile} | seção=${heading}`,
      content.trim(),
    ].join('\n');
  });

  return [
    'Você é o assistente de FAQ da Acme Demo.',
    'Responda em português, de forma objetiva, usando APENAS os trechos abaixo.',
    'Se a resposta não estiver nos trechos, diga que não sabe.',
    'Não invente políticas, preços ou horários fora do contexto.',
    '',
    '### Contexto',
    contextBlocks.join('\n\n'),
    '',
    '### Pergunta',
    question.trim(),
    '',
    '### Resposta',
  ].join('\n');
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
