/** Papel de uma mensagem na sessão por chatId. */
export type SessionRole = 'user' | 'assistant';

/** Mensagem persistida (histórico curto da conversa). */
export interface SessionMessage {
  role: SessionRole;
  content: string;
  createdAt: string;
}

/** Turno mínimo usado pelo RAG (sem metadados de persistência). */
export interface ConversationTurn {
  role: SessionRole;
  content: string;
}
