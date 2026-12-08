import { GrammyError, HttpError } from 'grammy';
import {
  classifyTelegramError,
  toTelegramLastError,
} from './telegram.diagnostics';

describe('telegram.diagnostics', () => {
  it('classifica 401 com dica de token', () => {
    const err = new GrammyError(
      'call',
      {
        ok: false,
        error_code: 401,
        description: 'Unauthorized',
      },
      'getMe',
      {},
    );

    const classified = classifyTelegramError(err, 'getMe');
    expect(classified.code).toBe(401);
    expect(classified.fatalForPolling).toBe(true);
    expect(classified.level).toBe('error');
    expect(classified.tip).toContain('TELEGRAM_BOT_TOKEN');
    expect(classified.cause).not.toMatch(/\d{8,}:[A-Za-z0-9_-]{20,}/);
  });

  it('classifica 409 com dica de instância duplicada / WSL', () => {
    const err = new GrammyError(
      'call',
      {
        ok: false,
        error_code: 409,
        description: 'Conflict: terminated by other getUpdates',
      },
      'getUpdates',
      {},
    );

    const classified = classifyTelegramError(err);
    expect(classified.code).toBe(409);
    expect(classified.fatalForPolling).toBe(true);
    expect(classified.tip.toLowerCase()).toContain('wsl');
  });

  it('classifica ETIMEDOUT via HttpError com tip de rede', () => {
    const nested = Object.assign(new Error('connect ETIMEDOUT'), {
      code: 'ETIMEDOUT',
    });
    const err = new HttpError('Network request for getUpdates failed', nested);

    const classified = classifyTelegramError(err, 'getUpdates');
    expect(classified.code).toBe('ETIMEDOUT');
    expect(classified.fatalForPolling).toBe(false);
    expect(classified.level).toBe('warn');
    expect(classified.tip).toContain('wsl --shutdown');
  });

  it('toTelegramLastError monta snapshot sem token', () => {
    const classified = classifyTelegramError(
      new GrammyError(
        'call',
        { ok: false, error_code: 401, description: 'Unauthorized' },
        'getMe',
        {},
      ),
      'getMe',
    );
    const last = toTelegramLastError(classified, 'getMe');
    expect(last.code).toBe(401);
    expect(last.method).toBe('getMe');
    expect(last.at).toMatch(/^\d{4}-/);
    expect(JSON.stringify(last)).not.toMatch(/REDACTED|token:\S+/i);
  });
});
