import { Injectable } from '@nestjs/common';
import { KnowledgeIngestionService } from '../knowledge/knowledge.ingestion.service';
import { OllamaService } from '../ollama/ollama.service';
import { SessionService } from '../session/session.service';
import { TelegramService } from '../telegram/telegram.service';
import type {
  HealthStatus,
  ReadinessStatus,
  TelegramCheck,
} from './health.types';

@Injectable()
export class HealthService {
  constructor(
    private readonly ollama: OllamaService,
    private readonly ingestion: KnowledgeIngestionService,
    private readonly session: SessionService,
    private readonly telegram: TelegramService,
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
    const telegram = this.checkTelegram();

    // Token ausente (disabled) NÃO degrada o readiness global — modo lab documentado.
    const degraded =
      ollama.status !== 'up' ||
      index.status !== 'up' ||
      sqlite.status !== 'up' ||
      telegram.status === 'down';

    return {
      status: degraded ? 'degraded' : 'ready',
      service: 'rag-telegram-faq',
      timestamp: new Date().toISOString(),
      checks: { ollama, index, sqlite, telegram },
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

  private checkTelegram(): TelegramCheck {
    const snap = this.telegram.getStatus();
    const check: TelegramCheck = {
      status: snap.status,
    };
    if (snap.username !== undefined) {
      check.username = snap.username;
    }
    if (snap.lastPollOkAt !== undefined) {
      check.lastPollOkAt = snap.lastPollOkAt;
    }
    if (snap.lastError !== undefined) {
      check.lastError = snap.lastError;
    }
    if (snap.status === 'disabled') {
      check.detail =
        'TELEGRAM_BOT_TOKEN ausente — bot off; app sobe em modo degradado documentado.';
    } else if (snap.status === 'down') {
      check.detail =
        snap.lastError?.cause ??
        'Long polling/Telegram indisponível (rede, 401 ou 409).';
    }
    return check;
  }
}
