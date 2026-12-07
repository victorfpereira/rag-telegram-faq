import { Module } from '@nestjs/common';
import { RagModule } from '../rag/rag.module';
import { SessionModule } from '../session/session.module';
import { TelegramService } from './telegram.service';

/**
 * Canal Telegram (grammy + long polling) → sessão + RAG.
 */
@Module({
  imports: [RagModule, SessionModule],
  providers: [TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
