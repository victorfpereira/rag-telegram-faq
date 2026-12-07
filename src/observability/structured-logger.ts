import type { LoggerService, LogLevel } from '@nestjs/common';
import { getCorrelationChatId } from './correlation.context';
import { resolveLogLevels } from './log-level';
import { sanitizeLogMessage, sanitizeLogMeta } from './log-sanitize';

type StructuredLogEntry = {
  ts: string;
  level: string;
  context?: string;
  message: string;
  chatId?: string;
  meta?: Record<string, unknown>;
  stack?: string;
};

/**
 * Logger JSON linha-a-linha (stdout/stderr).
 * Inclui chatId do AsyncLocalStorage quando houver; redige tokens.
 */
export class StructuredLogger implements LoggerService {
  private readonly enabled: Set<LogLevel>;

  constructor(levels?: LogLevel[]) {
    const resolved =
      levels ?? resolveLogLevels(process.env.LOG_LEVEL, process.env.NODE_ENV);
    this.enabled = new Set(resolved);
  }

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.write('log', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.write('warn', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.write('debug', message, optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.write('verbose', message, optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    this.write('fatal', message, optionalParams);
  }

  setLogLevels?(levels: LogLevel[]): void {
    this.enabled.clear();
    for (const level of levels) {
      this.enabled.add(level);
    }
  }

  private write(
    level: LogLevel,
    message: unknown,
    optionalParams: unknown[],
  ): void {
    if (!this.enabled.has(level)) {
      return;
    }

    const { context, stack, meta } = splitOptionalParams(optionalParams);
    const chatId = getCorrelationChatId();
    const entry: StructuredLogEntry = {
      ts: new Date().toISOString(),
      level,
      message: sanitizeLogMessage(message),
    };

    if (context !== undefined) {
      entry.context = context;
    }
    if (chatId !== undefined) {
      entry.chatId = chatId;
    }
    const safeMeta = sanitizeLogMeta(meta);
    if (safeMeta !== undefined && Object.keys(safeMeta).length > 0) {
      entry.meta = safeMeta;
    }
    if (stack !== undefined) {
      entry.stack = sanitizeLogMessage(stack);
    }

    const line = `${JSON.stringify(entry)}\n`;
    if (level === 'error' || level === 'fatal') {
      process.stderr.write(line);
      return;
    }
    process.stdout.write(line);
  }
}

function splitOptionalParams(optionalParams: unknown[]): {
  context?: string;
  stack?: string;
  meta?: Record<string, unknown>;
} {
  let context: string | undefined;
  let stack: string | undefined;
  let meta: Record<string, unknown> | undefined;

  for (const param of optionalParams) {
    if (typeof param === 'string') {
      if (looksLikeStack(param) && stack === undefined) {
        stack = param;
      } else if (context === undefined) {
        context = param;
      }
      continue;
    }
    if (isPlainObject(param)) {
      meta = { ...(meta ?? {}), ...param };
    }
  }

  return { context, stack, meta };
}

function looksLikeStack(value: string): boolean {
  return value.includes('\n') && /at\s+\S+/.test(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
