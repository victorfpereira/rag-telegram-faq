import { Module } from '@nestjs/common';
import { RagModule } from '../rag/rag.module';
import { TelegramService } from './telegram.service';

/**
 * Canal Telegram (grammy + long polling) → RAG.
 */
@Module({
  imports: [RagModule],
  providers: [TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
