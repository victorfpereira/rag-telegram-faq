import { Injectable, Logger } from '@nestjs/common';

export interface OllamaEmbedOptions {
  /** Timeout HTTP em ms (padrão 5s — evita travar boot/CI sem Ollama). */
  timeoutMs?: number;
}

/**
 * Cliente HTTP mínimo do Ollama.
 * Embeddings no passo 2; chat no passo 3. Falhas viram `null` + log (degradação graciosa).
 */
@Injectable()
export class OllamaService {
  private readonly logger = new Logger(OllamaService.name);
  private readonly baseUrl =
    process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
  private readonly embedModel =
    process.env.OLLAMA_EMBED_MODEL ?? 'nomic-embed-text';
  private readonly defaultTimeoutMs = 5_000;

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getEmbedModel(): string {
    return this.embedModel;
  }

  /**
   * Gera embedding via `POST /api/embeddings`.
   * Retorna `null` se Ollama estiver indisponível ou a resposta for inválida.
   */
  async embed(
    text: string,
    options: OllamaEmbedOptions = {},
  ): Promise<number[] | null> {
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      return null;
    }

    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const url = `${this.baseUrl.replace(/\/$/, '')}/api/embeddings`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.embedModel,
          prompt: trimmed,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(
          `Ollama embeddings HTTP ${response.status} em ${url} (modelo=${this.embedModel}).`,
        );
        return null;
      }

      const body = (await response.json()) as { embedding?: unknown };
      if (!Array.isArray(body.embedding) || body.embedding.length === 0) {
        this.logger.warn('Resposta Ollama embeddings sem vetor válido.');
        return null;
      }

      if (!body.embedding.every((value) => typeof value === 'number')) {
        this.logger.warn('Resposta Ollama embeddings com tipos inválidos.');
        return null;
      }

      return body.embedding;
    } catch (err: unknown) {
      this.logger.warn(
        `Ollama embeddings indisponível (${url}): ${describeError(err)}. ` +
          'A app continua; índice sem embeddings completos.',
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  chat(prompt: string): Promise<string> {
    void prompt;
    this.logger.warn(
      `OllamaService.chat é stub (base=${this.baseUrl}) — chat real no passo 3.`,
    );
    return Promise.resolve('Ollama chat ainda não implementado.');
  }
}

function describeError(err: unknown): string {
  if (err instanceof Error) {
    return err.name === 'AbortError' ? 'timeout' : err.message;
  }
  return String(err);
}
