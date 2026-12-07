import { Injectable } from '@nestjs/common';
import type { RagAnswerKind } from '../rag/rag.types';
import type { MetricsSnapshot } from './metrics.types';

/**
 * Contadores em memória do pipeline RAG (processo local).
 * Suficiente para demo/lab; reinicia com o processo.
 */
@Injectable()
export class MetricsService {
  private questionsTotal = 0;
  private answersOk = 0;
  private answersFallback = 0;
  private answersUnavailable = 0;
  private latencyCount = 0;
  private latencySumMs = 0;
  private latencyLastMs = 0;
  private latencyMaxMs = 0;

  recordRagAnswer(kind: RagAnswerKind, latencyMs: number): void {
    this.questionsTotal += 1;

    if (kind === 'ok') {
      this.answersOk += 1;
    } else if (kind === 'fallback') {
      this.answersFallback += 1;
    } else {
      this.answersUnavailable += 1;
    }

    const safeLatency = Number.isFinite(latencyMs) ? Math.max(0, latencyMs) : 0;
    this.latencyCount += 1;
    this.latencySumMs += safeLatency;
    this.latencyLastMs = safeLatency;
    if (safeLatency > this.latencyMaxMs) {
      this.latencyMaxMs = safeLatency;
    }
  }

  snapshot(): MetricsSnapshot {
    const avgMs =
      this.latencyCount === 0
        ? 0
        : Math.round((this.latencySumMs / this.latencyCount) * 100) / 100;

    return {
      service: 'rag-telegram-faq',
      timestamp: new Date().toISOString(),
      rag: {
        questionsTotal: this.questionsTotal,
        answersOk: this.answersOk,
        answersFallback: this.answersFallback,
        answersUnavailable: this.answersUnavailable,
        latency: {
          count: this.latencyCount,
          lastMs: this.latencyLastMs,
          avgMs,
          maxMs: this.latencyMaxMs,
        },
      },
    };
  }

  /** Só para testes — zera contadores. */
  reset(): void {
    this.questionsTotal = 0;
    this.answersOk = 0;
    this.answersFallback = 0;
    this.answersUnavailable = 0;
    this.latencyCount = 0;
    this.latencySumMs = 0;
    this.latencyLastMs = 0;
    this.latencyMaxMs = 0;
  }
}
