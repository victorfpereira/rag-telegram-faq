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

/** Liveness — processo Nest no ar. */
export type HealthStatus = {
  status: 'ok';
  service: string;
  timestamp: string;
};

/**
 * Readiness — estado das dependências (Ollama, índice, SQLite).
 * `ready` = tudo ok; `degraded` = app sobe mas RAG/deps limitados (lab).
 */
export type ReadinessStatus = {
  status: 'ready' | 'degraded';
  service: string;
  timestamp: string;
  checks: {
    ollama: OllamaCheck;
    index: IndexCheck;
    sqlite: SqliteCheck;
  };
};
