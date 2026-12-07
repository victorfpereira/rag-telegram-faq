import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Bot, Context } from 'grammy';
import { RagService } from '../rag/rag.service';
import type { RagAnswer } from '../rag/rag.types';
import { THINKING_MESSAGE, WELCOME_MESSAGE } from './telegram.messages';
import { TelegramService } from './telegram.service';

describe('TelegramService', () => {
  let service: TelegramService;
  let warnSpy: jest.SpyInstance;
  let answerMock: jest.Mock;

  beforeEach(async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    answerMock = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TelegramService,
        {
          provide: RagService,
          useValue: { answer: answerMock },
        },
      ],
    }).compile();

    service = module.get<TelegramService>(TelegramService);
  });

  afterEach(() => {
    warnSpy.mockRestore();
    delete process.env.TELEGRAM_BOT_TOKEN;
  });

  it('não inicia o bot sem TELEGRAM_BOT_TOKEN e registra warning claro', () => {
    service.start();

    expect(service.isRunning()).toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('TELEGRAM_BOT_TOKEN'),
    );
  });

  it('não inicia o bot com token só de espaços', () => {
    process.env.TELEGRAM_BOT_TOKEN = '   ';

    service.start();

    expect(service.isRunning()).toBe(false);
    expect(warnSpy).toHaveBeenCalled();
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

    it('registra /start e message:text', () => {
      service.registerHandlers(mockBot as Bot);

      expect(mockBot.command).toHaveBeenCalledWith(
        'start',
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

    it('encaminha texto livre para o RagService', async () => {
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
        message: { text: 'Qual o horário?' },
      } as unknown as Context;

      expect(textHandler).toBeDefined();
      await textHandler!(ctx);

      expect(reply).toHaveBeenNthCalledWith(1, THINKING_MESSAGE);
      expect(answerMock).toHaveBeenCalledWith('Qual o horário?');
      expect(reply).toHaveBeenNthCalledWith(2, 'Resposta com fontes');
    });

    it('não processa outros comandos via message:text', async () => {
      service.registerHandlers(mockBot as Bot);
      const reply = jest.fn().mockResolvedValue(undefined);
      const ctx = {
        reply,
        message: { text: '/help' },
      } as unknown as Context;

      await textHandler!(ctx);

      expect(reply).not.toHaveBeenCalled();
      expect(answerMock).not.toHaveBeenCalled();
    });
  });
});
