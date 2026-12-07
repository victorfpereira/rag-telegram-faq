import { Module } from '@nestjs/common';
import { SessionService } from './session.service';

/**
 * Stub de sessão por chatId (SQLite no passo 4).
 */
@Module({
  providers: [SessionService],
  exports: [SessionService],
})
export class SessionModule {}
