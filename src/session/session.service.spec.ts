import { Logger } from '@nestjs/common';
import { SessionService } from './session.service';

describe('SessionService', () => {
  let service: SessionService;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.SQLITE_PATH = ':memory:';
    process.env.SESSION_WINDOW_SIZE = '4';
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    service = new SessionService();
    service.onModuleInit();
  });

  afterEach(() => {
    service.onModuleDestroy();
    logSpy.mockRestore();
    delete process.env.SQLITE_PATH;
    delete process.env.SESSION_WINDOW_SIZE;
  });

  it('lê janela e path das envs', () => {
    expect(service.getWindowSize()).toBe(4);
    expect(service.getDbPath()).toBe(':memory:');
  });

  it('append + getHistory respeitam a janela (prune)', () => {
    service.appendUser('100', 'u1');
    service.appendAssistant('100', 'a1');
    service.appendUser('100', 'u2');
    service.appendAssistant('100', 'a2');
    service.appendUser('100', 'u3');
    service.appendAssistant('100', 'a3');

    const history = service.getHistory('100');
    expect(history).toHaveLength(4);
    expect(history.map((m) => m.content)).toEqual(['u2', 'a2', 'u3', 'a3']);
  });

  it('clear zera a sessão do chat', () => {
    service.appendUser('200', 'oi');
    service.clear('200');
    expect(service.getHistory('200')).toEqual([]);
  });

  it('getConversationTurns omite createdAt', () => {
    service.appendUser('300', 'pergunta');
    expect(service.getConversationTurns('300')).toEqual([
      { role: 'user', content: 'pergunta' },
    ]);
  });

  it('ping retorna ok com store aberto', () => {
    expect(service.ping()).toEqual({ ok: true });
  });
});
