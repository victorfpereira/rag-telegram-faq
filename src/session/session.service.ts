import { Injectable, Logger } from '@nestjs/common';

/**
 * Placeholder de histórico por usuário.
 * Passo 4: SQLite + /reset.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  getHistory(chatId: string): string[] {
    void chatId;
    this.logger.warn('SessionService é um stub — SQLite no passo 4.');
    return [];
  }

  clear(chatId: string): void {
    void chatId;
    this.logger.warn('SessionService.clear é um stub — SQLite no passo 4.');
  }
}
