import { GrammyError, HttpError } from 'grammy';
import type { TelegramLastError } from './telegram.types';

export type ClassifiedTelegramError = {
  code?: string | number;
  cause: string;
  tip: string;
  /** 401/409 derrubam o loop do grammy — pedem restart com backoff. */
  fatalForPolling: boolean;
  level: 'warn' | 'error';
};

/**
 * Classifica erros grammy/rede em causa legível + dica de ação.
 * Nunca inclui o token (só códigos e mensagens sanitizadas pelo logger).
 */
export function classifyTelegramError(
  err: unknown,
  method?: string,
): ClassifiedTelegramError {
  if (err instanceof GrammyError) {
    return classifyGrammyError(err, method);
  }

  if (err instanceof HttpError) {
    return classifyHttpError(err, method);
  }

  const nested = unwrapNetworkLike(err);
  if (nested !== undefined) {
    return classifyNetworkCode(nested.code, nested.message, method);
  }

  const message = err instanceof Error ? err.message : String(err);
  return {
    cause: method
      ? `Falha Telegram em ${method}: ${message}`
      : `Falha Telegram: ${message}`,
    tip: 'Veja docker compose logs app e teste rede até api.telegram.org.',
    fatalForPolling: false,
    level: 'error',
  };
}

export function toTelegramLastError(
  classified: ClassifiedTelegramError,
  method?: string,
  at: Date = new Date(),
): TelegramLastError {
  return {
    at: at.toISOString(),
    code: classified.code,
    cause: classified.cause,
    tip: classified.tip,
    method,
  };
}

function classifyGrammyError(
  err: GrammyError,
  method?: string,
): ClassifiedTelegramError {
  const code = err.error_code;
  const where = method ?? err.method;

  if (code === 401) {
    return {
      code,
      cause: `Telegram rejeitou o token (401 Unauthorized) em ${where}.`,
      tip: 'Confira TELEGRAM_BOT_TOKEN no .env (BotFather). Nunca commit o token. Reinicie a app após corrigir.',
      fatalForPolling: true,
      level: 'error',
    };
  }

  if (code === 409) {
    return {
      code,
      cause: `Conflito de getUpdates (409) em ${where}: outra instância está no long polling.`,
      tip: 'Pare containers/processos duplicados (`docker compose ps`, outro `npm run start:dev`). No WSL: `wsl --shutdown` e suba de novo. Se persistir, revogue o token no BotFather.',
      fatalForPolling: true,
      level: 'error',
    };
  }

  if (code === 429) {
    return {
      code,
      cause: `Rate limit Telegram (429) em ${where}.`,
      tip: 'Aguarde retry_after; o grammy já faz backoff. Evite vários bots com o mesmo token.',
      fatalForPolling: false,
      level: 'warn',
    };
  }

  return {
    code,
    cause: `Telegram API ${code} em ${where}: ${err.description}`,
    tip: 'Consulte a descrição da API; se for 5xx, é instabilidade do Telegram — aguarde o retry.',
    fatalForPolling: false,
    level: code >= 500 ? 'warn' : 'error',
  };
}

function classifyHttpError(
  err: HttpError,
  method?: string,
): ClassifiedTelegramError {
  const nested = unwrapNetworkLike(err.error) ?? unwrapNetworkLike(err);
  if (nested !== undefined) {
    return classifyNetworkCode(nested.code, nested.message, method);
  }

  const message = err.message || String(err.error);
  return {
    cause: method
      ? `HTTP/rede falhou em ${method}: ${message}`
      : `HTTP/rede falhou ao falar com Telegram: ${message}`,
    tip: 'Teste DNS/rede no container (`getent hosts api.telegram.org`). No Docker Desktop/WSL, `wsl --shutdown` costuma recuperar a bridge.',
    fatalForPolling: false,
    level: 'warn',
  };
}

function classifyNetworkCode(
  code: string | undefined,
  message: string,
  method?: string,
): ClassifiedTelegramError {
  const where = method ? ` em ${method}` : '';
  const codePart = code ? ` (${code})` : '';

  if (code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT') {
    return {
      code,
      cause: `Timeout de rede até api.telegram.org${where}${codePart}.`,
      tip: 'Container sem saída para Telegram. Verifique DNS/firewall; no WSL tente `wsl --shutdown` e `docker compose up -d`. A app permanece no ar e retenta com backoff.',
      fatalForPolling: false,
      level: 'warn',
    };
  }

  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return {
      code,
      cause: `DNS não resolveu api.telegram.org${where}${codePart}.`,
      tip: 'Teste `getent hosts api.telegram.org` no container. Ajuste DNS do Docker/WSL e reinicie a rede.',
      fatalForPolling: false,
      level: 'warn',
    };
  }

  if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'EPIPE') {
    return {
      code,
      cause: `Conexão com Telegram interrompida${where}${codePart}: ${message}`,
      tip: 'Rede instável ou proxy bloqueando. Confira saída HTTPS do host/container; o polling retenta sozinho.',
      fatalForPolling: false,
      level: 'warn',
    };
  }

  return {
    code,
    cause: `Falha de rede Telegram${where}${codePart}: ${message}`,
    tip: 'Inspecione `docker compose logs app` e conectividade até api.telegram.org.',
    fatalForPolling: false,
    level: 'warn',
  };
}

function unwrapNetworkLike(
  value: unknown,
): { code?: string; message: string } | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === 'object') {
    const record = value as {
      code?: unknown;
      message?: unknown;
      cause?: unknown;
      error?: unknown;
    };
    const code = typeof record.code === 'string' ? record.code : undefined;
    const message =
      typeof record.message === 'string'
        ? record.message
        : value instanceof Error
          ? value.message
          : undefined;

    if (code !== undefined || message !== undefined) {
      return {
        code,
        message: message ?? code ?? 'erro de rede',
      };
    }

    if (record.cause !== undefined) {
      return unwrapNetworkLike(record.cause);
    }
    if (record.error !== undefined) {
      return unwrapNetworkLike(record.error);
    }
  }

  if (value instanceof Error) {
    const code = (value as NodeJS.ErrnoException).code;
    return {
      code: typeof code === 'string' ? code : undefined,
      message: value.message,
    };
  }

  return undefined;
}
