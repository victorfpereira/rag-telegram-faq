import { Module } from '@nestjs/common';
import { SessionService } from './session.service';

/**
 * Sessão por chatId em SQLite (histórico curto + /reset).
 */
@Module({
  providers: [SessionService],
  exports: [SessionService],
})
export class SessionModule {}
