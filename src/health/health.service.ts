import { Injectable } from '@nestjs/common';
import { KnowledgeIngestionService } from '../knowledge/knowledge.ingestion.service';
import { OllamaService } from '../ollama/ollama.service';
import { SessionService } from '../session/session.service';
import type { HealthStatus, ReadinessStatus } from './health.types';

@Injectable()
export class HealthService {
  constructor(
    private readonly ollama: OllamaService,
    private readonly ingestion: KnowledgeIngestionService,
    private readonly session: SessionService,
  ) {}

  getStatus(): HealthStatus {
    return {
      status: 'ok',
      service: 'rag-telegram-faq',
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness(): Promise<ReadinessStatus> {
    const [ollama, sqlite] = await Promise.all([
      this.checkOllama(),
      Promise.resolve(this.checkSqlite()),
    ]);
    const index = this.checkIndex();

    const degraded =
      ollama.status !== 'up' || index.status !== 'up' || sqlite.status !== 'up';

    return {
      status: degraded ? 'degraded' : 'ready',
      service: 'rag-telegram-faq',
      timestamp: new Date().toISOString(),
      checks: { ollama, index, sqlite },
    };
  }

  private async checkOllama(): Promise<ReadinessStatus['checks']['ollama']> {
    const probe = await this.ollama.ping();
    return {
      status: probe.ok ? 'up' : 'down',
      baseUrl: this.ollama.getBaseUrl(),
      latencyMs: probe.latencyMs,
      detail: probe.ok ? undefined : probe.detail,
    };
  }

  private checkIndex(): ReadinessStatus['checks']['index'] {
    const index = this.ingestion.getIndex();
    const last = this.ingestion.getLastResult();
    const chunks = index?.chunks.length ?? 0;
    const chunksEmbedded =
      index?.chunks.filter((chunk) => chunk.embedding.length > 0).length ?? 0;

    if (chunksEmbedded > 0) {
      return {
        status: 'up',
        chunks,
        chunksEmbedded,
        ingestionStatus: index?.status ?? last?.status,
        indexPath: last?.indexPath,
      };
    }

    if (chunks > 0) {
      return {
        status: 'degraded',
        chunks,
        chunksEmbedded,
        ingestionStatus: index?.status ?? last?.status,
        indexPath: last?.indexPath,
        detail: 'Índice presente sem embeddings utilizáveis.',
      };
    }

    return {
      status: 'down',
      chunks: 0,
      chunksEmbedded: 0,
      ingestionStatus: last?.status,
      indexPath: last?.indexPath,
      detail: last?.message ?? 'Índice ausente ou vazio.',
    };
  }

  private checkSqlite(): ReadinessStatus['checks']['sqlite'] {
    const path = this.session.getDbPath();
    const probe = this.session.ping();
    return {
      status: probe.ok ? 'up' : 'down',
      path,
      detail: probe.ok ? undefined : probe.detail,
    };
  }
}
