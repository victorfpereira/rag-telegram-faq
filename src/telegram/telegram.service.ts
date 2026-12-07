import { Injectable, Logger } from '@nestjs/common';

/**
 * Placeholder do bot Telegram.
 * Passo 1: conectar grammy, /start e eco de mensagem.
 */
@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);

  start(): void {
    this.logger.warn(
      'TelegramService é um stub — bot real no passo 1 (grammy).',
    );
  }
}
