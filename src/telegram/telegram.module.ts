import { Module } from '@nestjs/common';
import { TelegramService } from './telegram.service';

/**
 * Stub do canal Telegram (grammy no passo 1).
 */
@Module({
  providers: [TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
