/**
 * Redação defensiva: nunca vazar token Telegram nem trechos óbvios de segredo nos logs.
 */

const TOKEN_ENV_KEYS = ['TELEGRAM_BOT_TOKEN', 'BOT_TOKEN', 'API_KEY', 'SECRET'];

/** Padrão típico de token BotFather: 123456:ABC-... */
const TELEGRAM_TOKEN_RE = /\b\d{8,12}:[A-Za-z0-9_-]{20,}\b/g;

const SENSITIVE_KEY_RE =
  /(token|password|passwd|secret|authorization|api[_-]?key)/i;

export function sanitizeLogMessage(value: unknown): string {
  const raw = toPlainString(value);
  let sanitized = raw.replace(TELEGRAM_TOKEN_RE, '[REDACTED_TOKEN]');

  for (const key of TOKEN_ENV_KEYS) {
    const envValue = process.env[key]?.trim();
    if (envValue && envValue.length > 0) {
      sanitized = sanitized.split(envValue).join('[REDACTED_ENV]');
    }
  }

  return sanitized;
}

export function sanitizeLogMeta(
  meta: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (meta === undefined) {
    return undefined;
  }

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = '[REDACTED]';
      continue;
    }
    if (typeof value === 'string') {
      out[key] = sanitizeLogMessage(value);
      continue;
    }
    out[key] = value;
  }
  return out;
}

function toPlainString(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Error) {
    return value.message;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
