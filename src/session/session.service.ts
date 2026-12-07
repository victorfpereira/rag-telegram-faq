import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import type { ConversationTurn, SessionMessage } from './session.types';
import { SessionStore } from './session.store';

/**
 * Histórico curto por chatId (SQLite).
 * Janela configurável via SESSION_WINDOW_SIZE; /reset limpa a sessão.
 */
@Injectable()
export class SessionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionService.name);
  private readonly dbPath: string;
  private readonly windowSize: number;
  private store: SessionStore | undefined;

  constructor() {
    this.dbPath = resolveSqlitePath(process.env.SQLITE_PATH);
    this.windowSize = parsePositiveInt(process.env.SESSION_WINDOW_SIZE, 8);
  }

  onModuleInit(): void {
    this.store = SessionStore.open(this.dbPath);
    this.logger.log(
      `Sessão SQLite pronta (${this.dbPath}); janela=${this.windowSize} mensagens.`,
    );
  }

  onModuleDestroy(): void {
    this.store?.close();
    this.store = undefined;
  }

  getWindowSize(): number {
    return this.windowSize;
  }

  getDbPath(): string {
    return this.dbPath;
  }

  /** Probe SQLite para readiness (`GET /ready`). */
  ping(): { ok: boolean; detail?: string } {
    try {
      const ok = this.requireStore().ping();
      return ok
        ? { ok: true }
        : { ok: false, detail: 'SELECT 1 sem resultado.' };
    } catch (err: unknown) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /** Histórico recente (ordem cronológica) para o chat. */
  getHistory(chatId: string): SessionMessage[] {
    return this.requireStore().listRecent(chatId, this.windowSize);
  }

  /** Turnos sem metadados — entrada do RAG. */
  getConversationTurns(chatId: string): ConversationTurn[] {
    return this.getHistory(chatId).map((message) => ({
      role: message.role,
      content: message.content,
    }));
  }

  appendUser(chatId: string, content: string): void {
    this.append(chatId, 'user', content);
  }

  appendAssistant(chatId: string, content: string): void {
    this.append(chatId, 'assistant', content);
  }

  clear(chatId: string): void {
    this.requireStore().clear(chatId);
    this.logger.log(`Sessão limpa para chatId=${chatId}.`);
  }

  private append(
    chatId: string,
    role: SessionMessage['role'],
    content: string,
  ): void {
    const trimmed = content.trim();
    if (trimmed.length === 0) {
      return;
    }

    const store = this.requireStore();
    store.append(chatId, role, trimmed);
    store.prune(chatId, this.windowSize);
  }

  private requireStore(): SessionStore {
    if (this.store === undefined) {
      throw new Error(
        'SessionStore não inicializado — OnModuleInit ainda não rodou.',
      );
    }
    return this.store;
  }
}

function resolveSqlitePath(value: string | undefined): string {
  const trimmed = value?.trim();
  if (trimmed === undefined || trimmed.length === 0) {
    return './data/session.sqlite';
  }
  return trimmed;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}
