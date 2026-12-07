import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Contexto de correlação por request/mensagem (chatId).
 * Preenchido no canal Telegram; lido pelo StructuredLogger sem vazar conteúdo.
 */
export type CorrelationStore = {
  chatId?: string;
};

const storage = new AsyncLocalStorage<CorrelationStore>();

export function runWithCorrelation<T>(store: CorrelationStore, fn: () => T): T {
  return storage.run(store, fn);
}

export function getCorrelationChatId(): string | undefined {
  return storage.getStore()?.chatId;
}
