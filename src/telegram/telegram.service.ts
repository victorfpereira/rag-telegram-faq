import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Bot, Context } from 'grammy';
import { MetricsService } from '../observability/metrics.service';
import { runWithCorrelation } from '../observability/correlation.context';
import { RagService } from '../rag/rag.service';
import { SessionService } from '../session/session.service';
import {
  classifyTelegramError,
  toTelegramLastError,
} from './telegram.diagnostics';
import {
  RESET_MESSAGE,
  RESET_MISSING_CHAT_MESSAGE,
  THINKING_MESSAGE,
  WELCOME_MESSAGE,
} from './telegram.messages';
import type {
  TelegramRuntimeStatus,
  TelegramStatusSnapshot,
} from './telegram.types';

/** Intervalo mínimo entre logs de erro de rede repetidos (evita flood). */
const ERROR_LOG_COOLDOWN_MS = 30_000;
/** Backoff inicial / teto para reinício após 401/409 ou falha de boot. */
const RETRY_INITIAL_MS = 2_000;
const RETRY_MAX_MS = 60_000;

/**
 * Bot Telegram via grammy (long polling).
 * Sem TELEGRAM_BOT_TOKEN a app sobe só com health; o bot não inicia.
 * Texto livre → sessão + pipeline RAG; /reset limpa o histórico do chatId.
 *
 * Passo 8: status observável (up/down/disabled), logs de falha com dica,
 * retentativa com backoff sem derrubar a app.
 */
@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  private bot: Bot | undefined;
  private started = false;
  private stopping = false;
  private status: TelegramRuntimeStatus = 'disabled';
  private username: string | undefined;
  private lastPollOkAt: string | undefined;
  private lastError: TelegramStatusSnapshot['lastError'];
  private lastErrorLogAt = 0;
  private retryAttempt = 0;
  private retryTimer: NodeJS.Timeout | undefined;

  constructor(
    private readonly rag: RagService,
    private readonly session: SessionService,
    private readonly metrics: MetricsService,
  ) {}

  onModuleInit(): void {
    this.start();
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop();
  }

  /** Indica se o long polling está ativo (útil em testes). */
  isRunning(): boolean {
    return this.started;
  }

  /** Snapshot para `/ready` e `/metrics` (sem segredos). */
  getStatus(): TelegramStatusSnapshot {
    const snapshot: TelegramStatusSnapshot = {
      status: this.status,
    };
    if (this.username !== undefined) {
      snapshot.username = this.username;
    }
    if (this.lastPollOkAt !== undefined) {
      snapshot.lastPollOkAt = this.lastPollOkAt;
    }
    if (this.lastError !== undefined) {
      snapshot.lastError = this.lastError;
    }
    return snapshot;
  }

  start(): void {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!token) {
      this.status = 'disabled';
      this.username = undefined;
      this.publishMetrics();
      this.logger.warn(
        'TELEGRAM_BOT_TOKEN ausente ou vazio — bot Telegram não será iniciado. ' +
          'GET /health continua disponível; /ready marca telegram=disabled (sem degradar só por isso). ' +
          'Defina o token no .env para ativar o bot.',
      );
      return;
    }

    if (this.stopping) {
      return;
    }

    if (this.started && this.bot !== undefined) {
      return;
    }

    void this.launchBot(token);
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.clearRetryTimer();

    if (!this.bot) {
      this.started = false;
      return;
    }

    try {
      await this.bot.stop();
      this.logger.log('Bot Telegram parado.');
    } catch (err: unknown) {
      this.logger.warn(
        `Erro ao parar o bot: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.started = false;
      this.bot = undefined;
      this.stopping = false;
      this.publishMetrics();
    }
  }

  /** Registra handlers — separado para reuso em testes com Bot mockado. */
  registerHandlers(bot: Bot): void {
    bot.command('start', (ctx) => this.handleStart(ctx));
    bot.command('reset', (ctx) => this.handleReset(ctx));
    bot.on('message:text', (ctx) => this.handleText(ctx));
  }

  /**
   * Cria a instância grammy — hook para testes (mock de Bot).
   * Público na API da classe para o spec poder espionar sem `as any`.
   */
  createBot(token: string): Bot {
    return new Bot(token);
  }

  private async launchBot(token: string): Promise<void> {
    if (this.stopping) {
      return;
    }

    try {
      await this.stopBotInstance();
    } catch {
      // ignore — vamos recriar
    }

    const bot = this.createBot(token);
    this.installApiDiagnostics(bot);
    this.registerHandlers(bot);
    this.bot = bot;

    try {
      await bot.start({
        onStart: (info) => {
          this.started = true;
          this.retryAttempt = 0;
          this.status = 'up';
          this.username = info.username;
          this.markPollOk();
          this.logger.log(
            `telegram_bot_started Bot @${info.username} iniciado (long polling). Webhook fica para produção futura.`,
            {
              event: 'telegram_bot_started',
              username: info.username,
              mode: 'long_polling',
            },
          );
        },
      });
      // bot.start resolve quando o polling para (stop) — sem erro.
      this.started = false;
      if (!this.stopping) {
        this.status = this.status === 'disabled' ? 'disabled' : 'down';
        this.publishMetrics();
      }
    } catch (err: unknown) {
      this.started = false;
      this.bot = undefined;
      this.handleLaunchFailure(err);
    }
  }

  private installApiDiagnostics(bot: Bot): void {
    bot.api.config.use(async (prev, method, payload, signal) => {
      try {
        const result = await prev(method, payload, signal);
        if (method === 'getUpdates' || method === 'getMe') {
          this.markPollOk();
        }
        return result;
      } catch (err: unknown) {
        this.observeApiError(err, method);
        throw err;
      }
    });
  }

  private markPollOk(): void {
    this.lastPollOkAt = new Date().toISOString();
    this.status = 'up';
    this.lastError = undefined;
    this.publishMetrics();
  }

  private observeApiError(err: unknown, method: string): void {
    const classified = classifyTelegramError(err, method);
    this.status = 'down';
    this.lastError = toTelegramLastError(classified, method);
    this.publishMetrics();
    this.logClassified(classified, method);
  }

  private handleLaunchFailure(err: unknown): void {
    const classified = classifyTelegramError(err, 'start');
    this.status = 'down';
    this.lastError = toTelegramLastError(classified, 'start');
    this.publishMetrics();
    this.logClassified(classified, 'start', true);

    if (!this.stopping) {
      this.scheduleRestart();
    }
  }

  private logClassified(
    classified: ReturnType<typeof classifyTelegramError>,
    method: string,
    force = false,
  ): void {
    const now = Date.now();
    const isFatal = classified.fatalForPolling;
    if (
      !force &&
      !isFatal &&
      now - this.lastErrorLogAt < ERROR_LOG_COOLDOWN_MS
    ) {
      return;
    }
    this.lastErrorLogAt = now;

    const meta = {
      event: 'telegram_api_error',
      method,
      code: classified.code,
      cause: classified.cause,
      tip: classified.tip,
      fatalForPolling: classified.fatalForPolling,
    };

    if (classified.level === 'error') {
      this.logger.error(`telegram_api_error ${classified.cause}`, meta);
      return;
    }
    this.logger.warn(`telegram_api_error ${classified.cause}`, meta);
  }

  private scheduleRestart(): void {
    this.clearRetryTimer();
    const delay = Math.min(
      RETRY_MAX_MS,
      RETRY_INITIAL_MS * 2 ** this.retryAttempt,
    );
    this.retryAttempt += 1;

    this.logger.warn(
      `telegram_retry Reiniciando long polling em ${delay}ms (tentativa ${this.retryAttempt}).`,
      {
        event: 'telegram_retry',
        delayMs: delay,
        attempt: this.retryAttempt,
        tip: 'A app Nest continua no ar; /ready mostra telegram=down até o polling voltar.',
      },
    );

    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      if (this.stopping) {
        return;
      }
      const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
      if (!token) {
        this.status = 'disabled';
        this.publishMetrics();
        return;
      }
      void this.launchBot(token);
    }, delay);
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== undefined) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
  }

  private async stopBotInstance(): Promise<void> {
    if (!this.bot) {
      return;
    }
    const previous = this.bot;
    this.bot = undefined;
    this.started = false;
    try {
      await previous.stop();
    } catch {
      // instância já parada / falhou no start
    }
  }

  private publishMetrics(): void {
    this.metrics.setTelegramStatus(this.getStatus());
  }

  private async handleStart(ctx: Context): Promise<void> {
    await ctx.reply(WELCOME_MESSAGE);
  }

  private async handleReset(ctx: Context): Promise<void> {
    const chatId = resolveChatId(ctx);
    if (chatId === undefined) {
      await ctx.reply(RESET_MISSING_CHAT_MESSAGE);
      return;
    }

    await runWithCorrelation({ chatId }, async () => {
      this.session.clear(chatId);
      this.logger.log('session_reset');
      await ctx.reply(RESET_MESSAGE);
    });
  }

  private async handleText(ctx: Context): Promise<void> {
    const text = ctx.message?.text;
    if (text === undefined) {
      return;
    }

    // Comandos (ex.: /start, /reset) também chegam como message:text;
    // o router do grammy já os tratou acima.
    if (text.startsWith('/')) {
      return;
    }

    const trimmed = text.trim();
    if (trimmed.length === 0) {
      return;
    }

    const chatId = resolveChatId(ctx);
    if (chatId === undefined) {
      this.logger.warn('Mensagem sem chatId — ignorando.');
      return;
    }

    await runWithCorrelation({ chatId }, async () => {
      await ctx.reply(THINKING_MESSAGE);

      const history = this.session.getConversationTurns(chatId);

      try {
        // Não logamos `trimmed` (conteúdo sensível da conversa).
        this.logger.log('rag_question_received');
        const answer = await this.rag.answer(trimmed, { history });
        this.session.appendUser(chatId, trimmed);
        this.session.appendAssistant(chatId, answer.text);
        await ctx.reply(answer.text);
      } catch (err: unknown) {
        this.logger.error(
          'Falha ao responder via RAG.',
          err instanceof Error ? err.stack : String(err),
        );
        await ctx.reply(
          'Ocorreu um erro ao consultar a base. Tente novamente em instantes.',
        );
      }
    });
  }
}

function resolveChatId(ctx: Context): string | undefined {
  const id = ctx.chat?.id;
  if (id === undefined || id === null) {
    return undefined;
  }
  return String(id);
}
