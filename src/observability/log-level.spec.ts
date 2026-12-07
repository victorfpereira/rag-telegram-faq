import { resolveLogLevels } from './log-level';

describe('resolveLogLevels', () => {
  it('respeita LOG_LEVEL explícito', () => {
    expect(resolveLogLevels('error', 'development')).toEqual([
      'error',
      'fatal',
    ]);
    expect(resolveLogLevels('warn', undefined)).toEqual([
      'warn',
      'error',
      'fatal',
    ]);
  });

  it('em production sem LOG_LEVEL usa warn+', () => {
    expect(resolveLogLevels(undefined, 'production')).toEqual([
      'warn',
      'error',
      'fatal',
    ]);
  });

  it('padrão de desenvolvimento é log+', () => {
    expect(resolveLogLevels(undefined, 'development')).toEqual([
      'log',
      'warn',
      'error',
      'fatal',
    ]);
  });

  it('aceita alias info → log', () => {
    expect(resolveLogLevels('info', undefined)[0]).toBe('log');
  });
});
