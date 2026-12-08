import { Injectable, Logger } from '@nestjs/common';
import { KnowledgeIngestionService } from '../knowledge/knowledge.ingestion.service';
import { MetricsService } from '../observability/metrics.service';
import { OllamaService } from '../ollama/ollama.service';
import { buildRetrievalQuery } from '../session/session.history';
import type { ConversationTurn } from '../session/session.types';
import {
  buildRagPrompt,
  FALLBACK_MESSAGE,
  formatAnswerWithSources,
  UNAVAILABLE_MESSAGE,
} from './rag.prompt';
import { retrieveTopK } from './rag.retrieve';
import type { RagAnswer } from './rag.types';

export interface RagAnswerOptions {
  /** Histórico curto da sessão (já limitado pela janela). */
  history?: readonly ConversationTurn[];
}

/**
 * Pipeline RAG: embed pergunta (+ contexto de sessão) → retrieve → prompt → chat → citação.
 */
@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private readonly topK: number;
  private readonly minScore: number;
  private readonly scoreRatio: number;

  constructor(
    private readonly ingestion: KnowledgeIngestionService,
    private readonly ollama: OllamaService,
    private readonly metrics: MetricsService,
  ) {
    this.topK = parsePositiveInt(process.env.RAG_TOP_K, 3);
    this.minScore = parseScore(process.env.RAG_MIN_SCORE, 0.35);
    this.scoreRatio = parseScore(process.env.RAG_SCORE_RATIO, 0.95);
  }

  getIndexedChunkCount(): number {
    return this.ingestion.getChunkCount();
  }

  getTopK(): number {
    return this.topK;
  }

  getMinScore(): number {
    return this.minScore;
  }

  getScoreRatio(): number {
    return this.scoreRatio;
  }

  async answer(
    question: string,
    options: RagAnswerOptions = {},
  ): Promise<RagAnswer> {
    const started = Date.now();
    const answer = await this.answerInternal(question, options);
    const latencyMs = Date.now() - started;
    this.metrics.recordRagAnswer(answer.kind, latencyMs);
    // Sem conteúdo da pergunta/resposta — só kind + latência (observabilidade segura).
    this.logger.log(
      `rag_done kind=${answer.kind} latencyMs=${latencyMs} sources=${answer.sources.length}`,
    );
    return answer;
  }

  private async answerInternal(
    question: string,
    options: RagAnswerOptions,
  ): Promise<RagAnswer> {
    const trimmed = question.trim();
    if (trimmed.length === 0) {
      return {
        kind: 'fallback',
        text: FALLBACK_MESSAGE,
        sources: [],
      };
    }

    const history = options.history ?? [];
    const retrievalQuery = buildRetrievalQuery(trimmed, history);

    const index = this.ingestion.getIndex();
    const embeddedChunks =
      index?.chunks.filter((chunk) => chunk.embedding.length > 0) ?? [];

    if (embeddedChunks.length === 0) {
      this.logger.warn(
        'Índice sem embeddings utilizáveis — respondendo unavailable.',
      );
      return {
        kind: 'unavailable',
        text: UNAVAILABLE_MESSAGE,
        sources: [],
      };
    }

    const queryEmbedding = await this.ollama.embed(retrievalQuery);
    if (queryEmbedding === null) {
      this.logger.warn(
        'Falha ao embedar a pergunta — respondendo unavailable.',
      );
      return {
        kind: 'unavailable',
        text: UNAVAILABLE_MESSAGE,
        sources: [],
      };
    }

    const sources = retrieveTopK(queryEmbedding, embeddedChunks, {
      topK: this.topK,
      minScore: this.minScore,
      scoreRatio: this.scoreRatio,
    });

    if (sources.length === 0) {
      this.logger.log(
        `Nenhum chunk acima do limiar ${this.minScore} — fallback.`,
      );
      return {
        kind: 'fallback',
        text: FALLBACK_MESSAGE,
        sources: [],
      };
    }

    this.logger.log(
      `retrieve hits=${sources.length} topScore=${sources[0].score.toFixed(3)} ` +
        `files=${sources.map((item) => item.chunk.sourceFile).join(',')}`,
    );

    const prompt = buildRagPrompt(trimmed, sources, history);
    const generated = await this.ollama.chat(prompt);
    if (generated === null) {
      this.logger.warn('Falha no chat Ollama — respondendo unavailable.');
      return {
        kind: 'unavailable',
        text: UNAVAILABLE_MESSAGE,
        sources,
      };
    }

    return {
      kind: 'ok',
      text: formatAnswerWithSources(generated, sources),
      sources,
    };
  }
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

function parseScore(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
    return fallback;
  }
  return parsed;
}
