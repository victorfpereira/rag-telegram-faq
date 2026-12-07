import { sanitizeLogMessage, sanitizeLogMeta } from './log-sanitize';

describe('log-sanitize', () => {
  const previousToken = process.env.TELEGRAM_BOT_TOKEN;

  afterEach(() => {
    if (previousToken === undefined) {
      delete process.env.TELEGRAM_BOT_TOKEN;
    } else {
      process.env.TELEGRAM_BOT_TOKEN = previousToken;
    }
  });

  it('redige padrão de token Telegram no texto', () => {
    const token = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';
    expect(sanitizeLogMessage(`token=${token}`)).toContain('[REDACTED_TOKEN]');
    expect(sanitizeLogMessage(`token=${token}`)).not.toContain(token);
  });

  it('redige valor de TELEGRAM_BOT_TOKEN do ambiente', () => {
    process.env.TELEGRAM_BOT_TOKEN = 'meu-segredo-super-longo';
    expect(sanitizeLogMessage('falha com meu-segredo-super-longo')).toBe(
      'falha com [REDACTED_ENV]',
    );
  });

  it('redige chaves sensíveis no meta', () => {
    const meta = sanitizeLogMeta({
      chatId: '42',
      token: 'abc',
      kind: 'ok',
    });
    expect(meta).toEqual({
      chatId: '42',
      token: '[REDACTED]',
      kind: 'ok',
    });
  });
});
