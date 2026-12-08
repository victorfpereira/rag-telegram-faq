import { Injectable, Logger } from '@nestjs/common';

export interface OllamaEmbedOptions {
  /** Timeout HTTP em ms (padrão 5s — evita travar boot/CI sem Ollama). */
  timeoutMs?: number;
}

export interface OllamaChatOptions {
  /** Timeout HTTP em ms (padrão 60s — chat local pode ser lento). */
  timeoutMs?: number;
  /** Temperatura do generate (padrão baixo — FAQ factual com modelo leve). */
  temperature?: number;
}

/**
 * Cliente HTTP mínimo do Ollama (embeddings + chat).
 * Falhas viram `null` + log (degradação graciosa — app sobe sem Ollama).
 */
@Injectable()
export class OllamaService {
  private readonly logger = new Logger(OllamaService.name);
  private readonly baseUrl =
    process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434';
  private readonly embedModel =
    process.env.OLLAMA_EMBED_MODEL ?? 'nomic-embed-text';
  private readonly chatModel = process.env.OLLAMA_CHAT_MODEL ?? 'llama3.2:1b';
  private readonly chatTemperature: number;
  private readonly defaultEmbedTimeoutMs = 5_000;
  private readonly defaultChatTimeoutMs = 60_000;

  constructor() {
    this.chatTemperature = parseTemperature(
      process.env.OLLAMA_CHAT_TEMPERATURE,
      0.1,
    );
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getEmbedModel(): string {
    return this.embedModel;
  }

  getChatModel(): string {
    return this.chatModel;
  }

  getChatTemperature(): number {
    return this.chatTemperature;
  }

  /**
   * Probe leve para readiness (`GET /api/tags`).
   * Timeout curto — não bloqueia health se Ollama estiver off.
   */
  async ping(timeoutMs = 2_000): Promise<{
    ok: boolean;
    latencyMs: number;
    detail?: string;
  }> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/api/tags`;
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
      });
      const latencyMs = Date.now() - started;
      if (!response.ok) {
        return {
          ok: false,
          latencyMs,
          detail: `HTTP ${response.status}`,
        };
      }
      return { ok: true, latencyMs };
    } catch (err: unknown) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        detail: describeError(err),
      };
    } finally {
      clearTimeout(timer);
    }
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

    const timeoutMs = options.timeoutMs ?? this.defaultEmbedTimeoutMs;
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

  /**
   * Gera resposta via `POST /api/generate` (stream=false).
   * Retorna `null` se Ollama/modelo estiver indisponível.
   */
  async chat(
    prompt: string,
    options: OllamaChatOptions = {},
  ): Promise<string | null> {
    const trimmed = prompt.trim();
    if (trimmed.length === 0) {
      return null;
    }

    const timeoutMs = options.timeoutMs ?? this.defaultChatTimeoutMs;
    const temperature = options.temperature ?? this.chatTemperature;
    const url = `${this.baseUrl.replace(/\/$/, '')}/api/generate`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.chatModel,
          prompt: trimmed,
          stream: false,
          options: { temperature },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(
          `Ollama chat HTTP ${response.status} em ${url} (modelo=${this.chatModel}).`,
        );
        return null;
      }

      const body = (await response.json()) as { response?: unknown };
      if (typeof body.response !== 'string' || body.response.trim() === '') {
        this.logger.warn('Resposta Ollama chat sem texto válido.');
        return null;
      }

      return body.response.trim();
    } catch (err: unknown) {
      this.logger.warn(
        `Ollama chat indisponível (${url}): ${describeError(err)}.`,
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

function describeError(err: unknown): string {
  if (err instanceof Error) {
    return err.name === 'AbortError' ? 'timeout' : err.message;
  }
  return String(err);
}

function parseTemperature(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 2) {
    return fallback;
  }
  return parsed;
}
