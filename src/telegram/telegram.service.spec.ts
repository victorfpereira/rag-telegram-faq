import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Bot, Context, GrammyError, HttpError } from 'grammy';
import { MetricsService } from '../observability/metrics.service';
import { RagService } from '../rag/rag.service';
import type { RagAnswer } from '../rag/rag.types';
import { SessionService } from '../session/session.service';
import {
  RESET_MESSAGE,
  THINKING_MESSAGE,
  WELCOME_MESSAGE,
} from './telegram.messages';
import { TelegramService } from './telegram.service';

describe('TelegramService', () => {
  let service: TelegramService;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;
  let answerMock: jest.Mock;
  let getTurnsMock: jest.Mock;
  let appendUserMock: jest.Mock;
  let appendAssistantMock: jest.Mock;
  let clearMock: jest.Mock;
  let metrics: MetricsService;

  beforeEach(async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    answerMock = jest.fn();
    getTurnsMock = jest.fn().mockReturnValue([]);
    appendUserMock = jest.fn();
    appendAssistantMock = jest.fn();
    clearMock = jest.fn();
    metrics = new MetricsService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TelegramService,
        {
          provide: RagService,
          useValue: { answer: answerMock },
        },
        {
          provide: SessionService,
          useValue: {
            getConversationTurns: getTurnsMock,
            appendUser: appendUserMock,
            appendAssistant: appendAssistantMock,
            clear: clearMock,
          },
        },
        {
          provide: MetricsService,
          useValue: metrics,
        },
      ],
    }).compile();

    service = module.get<TelegramService>(TelegramService);
  });

  afterEach(async () => {
    await service.stop();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
    logSpy.mockRestore();
    delete process.env.TELEGRAM_BOT_TOKEN;
    jest.useRealTimers();
  });

  it('não inicia o bot sem TELEGRAM_BOT_TOKEN e registra warning claro', () => {
    service.start();

    expect(service.isRunning()).toBe(false);
    expect(service.getStatus().status).toBe('disabled');
    expect(metrics.snapshot().telegram.status).toBe('disabled');
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('TELEGRAM_BOT_TOKEN'),
    );
  });

  it('não inicia o bot com token só de espaços', () => {
    process.env.TELEGRAM_BOT_TOKEN = '   ';

    service.start();

    expect(service.isRunning()).toBe(false);
    expect(service.getStatus().status).toBe('disabled');
    expect(warnSpy).toHaveBeenCalled();
  });

  describe('launch com Bot mockado (grammy)', () => {
    type ApiTransformer = (
      prev: (
        method: string,
        payload: Record<string, unknown>,
        signal?: AbortSignal,
      ) => Promise<unknown>,
      method: string,
      payload: Record<string, unknown>,
      signal?: AbortSignal,
    ) => Promise<unknown>;

    let transformers: ApiTransformer[];
    let startImpl: jest.Mock;
    let mockBot: {
      start: jest.Mock;
      stop: jest.Mock;
      command: jest.Mock;
      on: jest.Mock;
      api: {
        config: {
          use: jest.Mock;
          installedTransformers: () => ApiTransformer[];
        };
      };
    };

    beforeEach(() => {
      transformers = [];
      startImpl = jest.fn();
      mockBot = {
        start: startImpl,
        stop: jest.fn().mockResolvedValue(undefined),
        command: jest.fn().mockReturnThis(),
        on: jest.fn().mockReturnThis(),
        api: {
          config: {
            use: jest.fn((t: ApiTransformer) => {
              transformers.push(t);
            }),
            installedTransformers: () => transformers,
          },
        },
      };

      jest
        .spyOn(service, 'createBot')
        .mockReturnValue(mockBot as unknown as Bot);
    });

    it('loga boot com username via onStart e marca status up', async () => {
      process.env.TELEGRAM_BOT_TOKEN =
        '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';

      startImpl.mockImplementation(
        async (opts: {
          onStart?: (info: { username: string }) => void | Promise<void>;
        }) => {
          await Promise.resolve(opts.onStart?.({ username: 'acme_faq_bot' }));
          return new Promise(() => {
            /* polling fica aberto até stop */
          });
        },
      );

      service.start();
      await flushMicrotasks();

      expect(service.getStatus().status).toBe('up');
      expect(service.getStatus().username).toBe('acme_faq_bot');
      expect(service.getStatus().lastPollOkAt).toBeDefined();
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('telegram_bot_started'),
        expect.objectContaining({
          event: 'telegram_bot_started',
          username: 'acme_faq_bot',
        }),
      );
      expect(JSON.stringify(logSpy.mock.calls)).not.toContain(
        'AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw',
      );
    });

    it('em 401 loga error com tip e agenda retry sem derrubar', async () => {
      jest.useFakeTimers();
      process.env.TELEGRAM_BOT_TOKEN =
        '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';

      const unauthorized = new GrammyError(
        'call to getMe',
        { ok: false, error_code: 401, description: 'Unauthorized' },
        'getMe',
        {},
      );
      startImpl.mockRejectedValue(unauthorized);

      service.start();
      await flushMicrotasks();

      expect(service.getStatus().status).toBe('down');
      expect(service.getStatus().lastError?.code).toBe(401);
      expect(service.getStatus().lastError?.tip).toContain(
        'TELEGRAM_BOT_TOKEN',
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('telegram_api_error'),
        expect.objectContaining({ code: 401 }),
      );
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('telegram_retry'),
        expect.objectContaining({ event: 'telegram_retry' }),
      );

      // Nova tentativa após backoff — ainda mockado para falhar; app segue.
      startImpl.mockClear();
      await jest.advanceTimersByTimeAsync(2_000);
      await flushMicrotasks();
      expect(startImpl).toHaveBeenCalled();
    });

    it('captura ETIMEDOUT no transformer de getUpdates e marca down', async () => {
      process.env.TELEGRAM_BOT_TOKEN =
        '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';

      startImpl.mockImplementation(
        async (opts: {
          onStart?: (info: { username: string }) => void | Promise<void>;
        }) => {
          await Promise.resolve(opts.onStart?.({ username: 'acme_faq_bot' }));
          const transformer = transformers[0];
          expect(transformer).toBeDefined();
          const nested = Object.assign(new Error('connect ETIMEDOUT'), {
            code: 'ETIMEDOUT',
          });
          const failingPrev = (): Promise<unknown> =>
            Promise.reject(
              new HttpError('Network request for "getUpdates" failed', nested),
            );
          await expect(
            transformer(failingPrev, 'getUpdates', {}),
          ).rejects.toBeInstanceOf(HttpError);

          return new Promise(() => {
            /* keep alive */
          });
        },
      );

      service.start();
      await flushMicrotasks();

      expect(service.getStatus().status).toBe('down');
      expect(service.getStatus().lastError?.code).toBe('ETIMEDOUT');
      expect(service.getStatus().lastError?.tip).toContain('wsl --shutdown');
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('telegram_api_error'),
        expect.objectContaining({ code: 'ETIMEDOUT' }),
      );
      expect(metrics.snapshot().telegram.status).toBe('down');
    });

    it('em 409 loga tip de conflito / instância duplicada', async () => {
      process.env.TELEGRAM_BOT_TOKEN =
        '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';

      startImpl.mockRejectedValue(
        new GrammyError(
          'call',
          {
            ok: false,
            error_code: 409,
            description: 'Conflict: terminated by other getUpdates',
          },
          'getUpdates',
          {},
        ),
      );

      service.start();
      await flushMicrotasks();

      expect(service.getStatus().lastError?.code).toBe(409);
      expect(service.getStatus().lastError?.tip).toMatch(
        /wsl|duplicad|getUpdates/i,
      );
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('telegram_api_error'),
        expect.objectContaining({ code: 409 }),
      );
    });
  });

  describe('registerHandlers (bot mockado)', () => {
    type Handler = (ctx: Context) => Promise<void> | void;

    let commandHandlers: Map<string, Handler>;
    let textHandler: Handler | undefined;
    let mockBot: Pick<Bot, 'command' | 'on'>;

    beforeEach(() => {
      commandHandlers = new Map();
      textHandler = undefined;

      mockBot = {
        command: jest.fn((name: string, handler: Handler) => {
          commandHandlers.set(name, handler);
          return mockBot as Bot;
        }),
        on: jest.fn((filter: string, handler: Handler) => {
          if (filter === 'message:text') {
            textHandler = handler;
          }
          return mockBot as Bot;
        }),
      };
    });

    it('registra /start, /reset e message:text', () => {
      service.registerHandlers(mockBot as Bot);

      expect(mockBot.command).toHaveBeenCalledWith(
        'start',
        expect.any(Function),
      );
      expect(mockBot.command).toHaveBeenCalledWith(
        'reset',
        expect.any(Function),
      );
      expect(mockBot.on).toHaveBeenCalledWith(
        'message:text',
        expect.any(Function),
      );
    });

    it('/start responde com boas-vindas em PT', async () => {
      service.registerHandlers(mockBot as Bot);
      const reply = jest.fn().mockResolvedValue(undefined);
      const ctx = { reply } as unknown as Context;

      const start = commandHandlers.get('start');
      expect(start).toBeDefined();
      await start!(ctx);

      expect(reply).toHaveBeenCalledWith(WELCOME_MESSAGE);
    });

    it('/reset limpa a sessão do chatId', async () => {
      service.registerHandlers(mockBot as Bot);
      const reply = jest.fn().mockResolvedValue(undefined);
      const ctx = {
        reply,
        chat: { id: 55 },
      } as unknown as Context;

      const reset = commandHandlers.get('reset');
      expect(reset).toBeDefined();
      await reset!(ctx);

      expect(clearMock).toHaveBeenCalledWith('55');
      expect(reply).toHaveBeenCalledWith(RESET_MESSAGE);
    });

    it('encaminha texto livre para o RagService com histórico e persiste turnos', async () => {
      const prior = [{ role: 'user' as const, content: 'pergunta anterior' }];
      getTurnsMock.mockReturnValue(prior);

      const ragAnswer: RagAnswer = {
        kind: 'ok',
        text: 'Resposta com fontes',
        sources: [],
      };
      answerMock.mockResolvedValue(ragAnswer);

      service.registerHandlers(mockBot as Bot);
      const reply = jest.fn().mockResolvedValue(undefined);
      const ctx = {
        reply,
        chat: { id: 77 },
        message: { text: 'Qual o horário?' },
      } as unknown as Context;

      expect(textHandler).toBeDefined();
      await textHandler!(ctx);

      expect(reply).toHaveBeenNthCalledWith(1, THINKING_MESSAGE);
      expect(getTurnsMock).toHaveBeenCalledWith('77');
      expect(answerMock).toHaveBeenCalledWith('Qual o horário?', {
        history: prior,
      });
      expect(appendUserMock).toHaveBeenCalledWith('77', 'Qual o horário?');
      expect(appendAssistantMock).toHaveBeenCalledWith(
        '77',
        'Resposta com fontes',
      );
      expect(reply).toHaveBeenNthCalledWith(2, 'Resposta com fontes');
    });

    it('não processa outros comandos via message:text', async () => {
      service.registerHandlers(mockBot as Bot);
      const reply = jest.fn().mockResolvedValue(undefined);
      const ctx = {
        reply,
        chat: { id: 1 },
        message: { text: '/help' },
      } as unknown as Context;

      await textHandler!(ctx);

      expect(reply).not.toHaveBeenCalled();
      expect(answerMock).not.toHaveBeenCalled();
    });
  });
});

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}
