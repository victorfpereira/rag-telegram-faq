/** Estado operacional do canal Telegram (lab / readiness). */
export type TelegramRuntimeStatus = 'up' | 'down' | 'disabled';

export type TelegramLastError = {
  at: string;
  /** Código HTTP Telegram (401/409/…) ou código de rede (ETIMEDOUT, ENOTFOUND…). */
  code?: string | number;
  cause: string;
  tip: string;
  method?: string;
};

export type TelegramStatusSnapshot = {
  status: TelegramRuntimeStatus;
  username?: string;
  lastPollOkAt?: string;
  lastError?: TelegramLastError;
};
