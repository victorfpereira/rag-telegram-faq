import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Bot, Context } from 'grammy';
import { RagService } from '../rag/rag.service';
import { THINKING_MESSAGE, WELCOME_MESSAGE } from './telegram.messages';

/**
 * Bot Telegram via grammy (long polling).
 * Sem TELEGRAM_BOT_TOKEN a app sobe só com health; o bot não inicia.
 * Texto livre → pipeline RAG (passo 3).
 */
@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  private bot: Bot | undefined;
  private started = false;

  constructor(private readonly rag: RagService) {}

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

  start(): void {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!token) {
      this.logger.warn(
        'TELEGRAM_BOT_TOKEN ausente ou vazio — bot Telegram não será iniciado. ' +
          'GET /health continua disponível. Defina o token no .env para ativar o bot.',
      );
      return;
    }

    if (this.started) {
      return;
    }

    const bot = new Bot(token);
    this.registerHandlers(bot);
    this.bot = bot;

    // bot.start() bloqueia até stop(); não awaitamos o loop de polling.
    void bot
      .start({
        onStart: (info) => {
          this.started = true;
          this.logger.log(
            `Bot @${info.username} iniciado (long polling). Webhook fica para produção futura.`,
          );
        },
      })
      .catch((err: unknown) => {
        this.started = false;
        this.logger.error(
          'Falha ao iniciar o bot Telegram (long polling).',
          err instanceof Error ? err.stack : String(err),
        );
      });
  }

  async stop(): Promise<void> {
    if (!this.bot) {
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
    }
  }

  /** Registra handlers — separado para reuso em testes com Bot mockado. */
  registerHandlers(bot: Bot): void {
    bot.command('start', (ctx) => this.handleStart(ctx));
    bot.on('message:text', (ctx) => this.handleText(ctx));
  }

  private async handleStart(ctx: Context): Promise<void> {
    await ctx.reply(WELCOME_MESSAGE);
  }

  private async handleText(ctx: Context): Promise<void> {
    const text = ctx.message?.text;
    if (text === undefined) {
      return;
    }

    // Comandos (ex.: /start) também chegam como message:text; o router do grammy
    // já tratou /start acima. Ignora outros comandos neste passo.
    if (text.startsWith('/')) {
      return;
    }

    const trimmed = text.trim();
    if (trimmed.length === 0) {
      return;
    }

    await ctx.reply(THINKING_MESSAGE);

    try {
      const answer = await this.rag.answer(trimmed);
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
  }
}
