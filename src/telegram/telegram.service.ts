import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Bot, Context } from 'grammy';
import { runWithCorrelation } from '../observability/correlation.context';
import { RagService } from '../rag/rag.service';
import { SessionService } from '../session/session.service';
import {
  RESET_MESSAGE,
  RESET_MISSING_CHAT_MESSAGE,
  THINKING_MESSAGE,
  WELCOME_MESSAGE,
} from './telegram.messages';

/**
 * Bot Telegram via grammy (long polling).
 * Sem TELEGRAM_BOT_TOKEN a app sobe só com health; o bot não inicia.
 * Texto livre → sessão + pipeline RAG; /reset limpa o histórico do chatId.
 */
@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramService.name);
  private bot: Bot | undefined;
  private started = false;

  constructor(
    private readonly rag: RagService,
    private readonly session: SessionService,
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
    bot.command('reset', (ctx) => this.handleReset(ctx));
    bot.on('message:text', (ctx) => this.handleText(ctx));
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
