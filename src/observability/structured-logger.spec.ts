import { runWithCorrelation } from './correlation.context';
import { StructuredLogger } from './structured-logger';

describe('StructuredLogger', () => {
  let stdoutSpy: jest.SpyInstance;
  let stderrSpy: jest.SpyInstance;

  beforeEach(() => {
    stdoutSpy = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    stderrSpy = jest
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);
  });

  afterEach(() => {
    stdoutSpy.mockRestore();
    stderrSpy.mockRestore();
  });

  it('emite JSON com chatId de correlação', () => {
    const logger = new StructuredLogger(['log', 'warn', 'error', 'fatal']);

    runWithCorrelation({ chatId: '99' }, () => {
      logger.log('rag_answer kind=ok', 'TelegramService');
    });

    expect(stdoutSpy).toHaveBeenCalled();
    const firstCall = stdoutSpy.mock.calls[0] as unknown as [string];
    const entry = JSON.parse(String(firstCall[0])) as {
      level: string;
      message: string;
      context: string;
      chatId: string;
    };
    expect(entry.level).toBe('log');
    expect(entry.message).toBe('rag_answer kind=ok');
    expect(entry.context).toBe('TelegramService');
    expect(entry.chatId).toBe('99');
  });

  it('respeita LOG_LEVEL (filtra debug)', () => {
    const logger = new StructuredLogger(['error', 'fatal']);
    logger.debug('não deve aparecer', 'Ctx');
    expect(stdoutSpy).not.toHaveBeenCalled();
    logger.error('falha', 'Ctx');
    expect(stderrSpy).toHaveBeenCalled();
  });

  it('não vaza token no message', () => {
    const logger = new StructuredLogger(['log', 'warn', 'error', 'fatal']);
    const token = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';
    logger.log(`Bot token ${token}`, 'Boot');
    const firstCall = stdoutSpy.mock.calls[0] as unknown as [string];
    const line = String(firstCall[0]);
    expect(line).not.toContain(token);
    expect(line).toContain('[REDACTED_TOKEN]');
  });
});
