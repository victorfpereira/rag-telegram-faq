import { Test, TestingModule } from '@nestjs/testing';
import { KnowledgeIngestionService } from '../knowledge/knowledge.ingestion.service';
import { OllamaService } from '../ollama/ollama.service';
import { SessionService } from '../session/session.service';
import { TelegramService } from '../telegram/telegram.service';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: OllamaService,
          useValue: {
            getBaseUrl: () => 'http://localhost:11434',
            ping: jest
              .fn()
              .mockResolvedValue({ ok: false, latencyMs: 1, detail: 'down' }),
          },
        },
        {
          provide: KnowledgeIngestionService,
          useValue: {
            getIndex: () => null,
            getLastResult: () => null,
          },
        },
        {
          provide: SessionService,
          useValue: {
            getDbPath: () => ':memory:',
            ping: () => ({ ok: true }),
          },
        },
        {
          provide: TelegramService,
          useValue: {
            getStatus: () => ({ status: 'disabled' }),
          },
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('GET /health retorna ok (liveness)', () => {
    const result = controller.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('rag-telegram-faq');
    expect(result.timestamp).toBeDefined();
  });

  it('GET /ready reporta degraded sem Ollama/índice', async () => {
    const result = await controller.getReady();

    expect(result.status).toBe('degraded');
    expect(result.checks.ollama.status).toBe('down');
    expect(result.checks.index.status).toBe('down');
    expect(result.checks.sqlite.status).toBe('up');
    expect(result.checks.telegram.status).toBe('disabled');
  });
});
