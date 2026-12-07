import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { resolve } from 'node:path';
import { OllamaService } from '../ollama/ollama.service';
import { chunkMarkdown } from './knowledge.chunker';
import { readMarkdownDocuments } from './knowledge.reader';
import { KnowledgeStore } from './knowledge.store';
import type {
  EmbeddedChunk,
  IngestionResult,
  IngestionStatus,
  KnowledgeIndex,
} from './knowledge.types';

/**
 * Orquestra leitura → chunking → embeddings → persistência do índice.
 * Sem Ollama a app sobe; ingestão fica `skipped` / `failed` com warning.
 */
@Injectable()
export class KnowledgeIngestionService implements OnModuleInit {
  private readonly logger = new Logger(KnowledgeIngestionService.name);
  private readonly knowledgeDir: string;
  private readonly store: KnowledgeStore;
  private readonly ingestOnBoot: boolean;
  private lastResult: IngestionResult | null = null;
  private index: KnowledgeIndex | null = null;

  constructor(private readonly ollama: OllamaService) {
    this.knowledgeDir = resolve(
      process.cwd(),
      process.env.KNOWLEDGE_DIR ?? 'knowledge',
    );
    const indexPath = resolve(
      process.cwd(),
      process.env.KNOWLEDGE_INDEX_PATH ?? 'data/embeddings-index.json',
    );
    this.store = new KnowledgeStore(indexPath);
    this.ingestOnBoot = parseBool(process.env.KNOWLEDGE_INGEST_ON_BOOT, true);
  }

  async onModuleInit(): Promise<void> {
    if (!this.ingestOnBoot) {
      this.logger.log(
        'KNOWLEDGE_INGEST_ON_BOOT=false — ingestão automática desligada.',
      );
      this.index = await this.store.load();
      return;
    }

    this.lastResult = await this.ingest();
  }

  getLastResult(): IngestionResult | null {
    return this.lastResult;
  }

  getIndex(): KnowledgeIndex | null {
    return this.index;
  }

  getChunkCount(): number {
    return this.index?.chunks.length ?? 0;
  }

  async ingest(): Promise<IngestionResult> {
    const indexPath = this.store.getIndexPath();

    try {
      const documents = await readMarkdownDocuments(this.knowledgeDir);
      if (documents.length === 0) {
        const result = this.buildResult({
          status: 'skipped',
          filesRead: 0,
          chunksTotal: 0,
          chunksEmbedded: 0,
          message: `Nenhum .md em ${this.knowledgeDir}.`,
        });
        this.logger.warn(result.message);
        this.lastResult = result;
        return result;
      }

      const plainChunks = documents.flatMap((doc) =>
        chunkMarkdown(doc.sourceFile, doc.content),
      );

      const embedded: EmbeddedChunk[] = [];
      let chunksEmbedded = 0;
      let ollamaUnavailable = false;

      for (const chunk of plainChunks) {
        if (ollamaUnavailable) {
          embedded.push({ ...chunk, embedding: [] });
          continue;
        }

        const embedding = await this.ollama.embed(chunk.content);
        if (embedding !== null) {
          chunksEmbedded += 1;
          embedded.push({ ...chunk, embedding });
        } else {
          // Fail-fast: sem Ollama/modelo, não tenta chunk a chunk (boot/CI).
          ollamaUnavailable = true;
          embedded.push({ ...chunk, embedding: [] });
        }
      }

      const status = this.resolveStatus(plainChunks.length, chunksEmbedded);
      const index: KnowledgeIndex = {
        version: 1,
        model: this.ollama.getEmbedModel(),
        createdAt: new Date().toISOString(),
        status,
        chunks: embedded,
      };

      await this.store.save(index);
      this.index = index;

      const result = this.buildResult({
        status,
        filesRead: documents.length,
        chunksTotal: plainChunks.length,
        chunksEmbedded,
        message: this.describeStatus(
          status,
          documents.length,
          plainChunks.length,
          chunksEmbedded,
        ),
      });

      if (status === 'ready') {
        this.logger.log(result.message);
      } else {
        this.logger.warn(result.message);
      }

      this.lastResult = result;
      return result;
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : `Falha na ingestão: ${String(err)}`;
      const result = this.buildResult({
        status: 'failed',
        filesRead: 0,
        chunksTotal: 0,
        chunksEmbedded: 0,
        message,
      });
      this.logger.warn(`${result.message} (índice em ${indexPath}).`);
      this.lastResult = result;
      return result;
    }
  }

  private buildResult(partial: {
    status: IngestionStatus;
    filesRead: number;
    chunksTotal: number;
    chunksEmbedded: number;
    message: string;
  }): IngestionResult {
    return {
      ...partial,
      indexPath: this.store.getIndexPath(),
    };
  }

  private resolveStatus(
    chunksTotal: number,
    chunksEmbedded: number,
  ): IngestionStatus {
    if (chunksTotal === 0) {
      return 'skipped';
    }
    if (chunksEmbedded === 0) {
      return 'failed';
    }
    if (chunksEmbedded < chunksTotal) {
      return 'partial';
    }
    return 'ready';
  }

  private describeStatus(
    status: IngestionStatus,
    filesRead: number,
    chunksTotal: number,
    chunksEmbedded: number,
  ): string {
    const base = `Ingestão knowledge: ${filesRead} arquivo(s), ${chunksTotal} chunk(s), ${chunksEmbedded} com embedding → ${this.store.getIndexPath()} [${status}]`;
    if (status === 'failed') {
      return `${base}. Ollama indisponível ou modelo ausente — app sobe sem índice utilizável.`;
    }
    if (status === 'partial') {
      return `${base}. Alguns embeddings falharam.`;
    }
    return base;
  }
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true;
  }
  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false;
  }
  return fallback;
}
