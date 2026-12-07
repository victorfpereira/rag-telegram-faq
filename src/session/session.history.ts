import type { ConversationTurn } from './session.types';

/**
 * Monta a string enviada ao embedder, enriquecida com histórico recente
 * para perguntas de seguimento (“e o preço?”, “isso vale no sábado?”).
 *
 * Determinístico (sem LLM): o lab deve continuar útil sem Ollama.
 */
export function buildRetrievalQuery(
  question: string,
  history: readonly ConversationTurn[],
): string {
  const trimmed = question.trim();
  if (trimmed.length === 0) {
    return trimmed;
  }
  if (history.length === 0) {
    return trimmed;
  }

  const recent = history.slice(-6);
  const lastUser = [...recent].reverse().find((turn) => turn.role === 'user');

  if (lastUser === undefined || !looksLikeFollowUp(trimmed)) {
    return trimmed;
  }

  return [`Contexto da conversa: ${lastUser.content.trim()}`, trimmed].join(
    '\n',
  );
}

/**
 * Texto curto do histórico para o prompt de chat (referências anafóricas).
 */
export function formatHistoryForPrompt(
  history: readonly ConversationTurn[],
): string {
  if (history.length === 0) {
    return '';
  }

  return history
    .map((turn) => `${turn.role}: ${turn.content.trim()}`)
    .join('\n');
}

/** Mantém só as N mensagens mais recentes (janela deslizante). */
export function trimToWindow<T>(items: readonly T[], windowSize: number): T[] {
  if (windowSize <= 0 || items.length <= windowSize) {
    return [...items];
  }
  return items.slice(items.length - windowSize);
}

function looksLikeFollowUp(question: string): boolean {
  const lower = question.toLowerCase();
  const words = lower.split(/\s+/).filter(Boolean);

  if (words.length <= 6) {
    return true;
  }

  return (
    /^(e |mas |então |isso |dessa |desse |daí |dai |e o |e a |qual |quanto |quando |como )/i.test(
      lower,
    ) ||
    lower.includes(' isso') ||
    lower.includes('desse') ||
    lower.includes('dessa') ||
    lower.includes('anterior')
  );
}
