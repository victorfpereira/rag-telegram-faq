import { Module } from '@nestjs/common';
import { TelegramService } from './telegram.service';

/**
 * Canal Telegram (grammy + long polling).
 */
@Module({
  providers: [TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
