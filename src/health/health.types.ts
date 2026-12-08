import type {
  TelegramLastError,
  TelegramRuntimeStatus,
} from '../telegram/telegram.types';

export type CheckStatus = 'up' | 'down' | 'degraded';

export type DependencyCheck = {
  status: CheckStatus;
  detail?: string;
  latencyMs?: number;
};

export type IndexCheck = DependencyCheck & {
  chunks: number;
  chunksEmbedded: number;
  ingestionStatus?: string;
  indexPath?: string;
};

export type SqliteCheck = DependencyCheck & {
  path: string;
};

export type OllamaCheck = DependencyCheck & {
  baseUrl: string;
};

/** Canal Telegram — `disabled` = sem token (não degrada o readiness global). */
export type TelegramCheck = {
  status: TelegramRuntimeStatus;
  username?: string;
  lastPollOkAt?: string;
  lastError?: TelegramLastError;
  detail?: string;
};

/** Liveness — processo Nest no ar. */
export type HealthStatus = {
  status: 'ok';
  service: string;
  timestamp: string;
};

/**
 * Readiness — estado das dependências (Ollama, índice, SQLite, Telegram).
 * `ready` = tudo ok; `degraded` = app sobe mas RAG/deps limitados (lab).
 * Token Telegram ausente → `telegram.disabled` e **não** força degraded sozinho.
 */
export type ReadinessStatus = {
  status: 'ready' | 'degraded';
  service: string;
  timestamp: string;
  checks: {
    ollama: OllamaCheck;
    index: IndexCheck;
    sqlite: SqliteCheck;
    telegram: TelegramCheck;
  };
};
