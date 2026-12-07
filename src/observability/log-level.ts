import type { LogLevel } from '@nestjs/common';

const ALL_LEVELS: LogLevel[] = [
  'verbose',
  'debug',
  'log',
  'warn',
  'error',
  'fatal',
];

/**
 * Resolve níveis ativos a partir de LOG_LEVEL (ou NODE_ENV).
 * Exemplos: `error`, `warn`, `log` (padrão), `debug`, `verbose`.
 */
export function resolveLogLevels(
  logLevelEnv: string | undefined,
  nodeEnv: string | undefined,
): LogLevel[] {
  const explicit = logLevelEnv?.trim().toLowerCase();
  if (explicit) {
    return levelsFromName(explicit);
  }

  if (nodeEnv?.trim().toLowerCase() === 'production') {
    return levelsFromName('warn');
  }

  return levelsFromName('log');
}

function levelsFromName(name: string): LogLevel[] {
  const normalized = name === 'info' ? 'log' : name;
  const index = ALL_LEVELS.indexOf(normalized as LogLevel);
  if (index < 0) {
    return levelsFromName('log');
  }
  return ALL_LEVELS.slice(index);
}
