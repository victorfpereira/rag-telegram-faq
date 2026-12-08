import type { TelegramStatusSnapshot } from '../telegram/telegram.types';

/** Snapshot JSON exposto em GET /metrics (lab — sem Prometheus). */
export type MetricsSnapshot = {
  service: string;
  timestamp: string;
  rag: {
    questionsTotal: number;
    answersOk: number;
    answersFallback: number;
    answersUnavailable: number;
    latency: {
      count: number;
      lastMs: number;
      avgMs: number;
      maxMs: number;
    };
  };
  /** Espelho do estado do canal (evita circular Observability↔Telegram). */
  telegram: TelegramStatusSnapshot;
};
