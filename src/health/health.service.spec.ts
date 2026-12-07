import type { KnowledgeIngestionService } from '../knowledge/knowledge.ingestion.service';
import type { OllamaService } from '../ollama/ollama.service';
import type { SessionService } from '../session/session.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  function build(opts: {
    ollamaOk?: boolean;
    chunksEmbedded?: number;
    sqliteOk?: boolean;
  }): HealthService {
    const chunksEmbedded = opts.chunksEmbedded ?? 0;
    const ollama = {
      getBaseUrl: () => 'http://ollama:11434',
      ping: jest.fn().mockResolvedValue({
        ok: opts.ollamaOk ?? false,
        latencyMs: 5,
        detail: opts.ollamaOk ? undefined : 'timeout',
      }),
    } as unknown as OllamaService;

    const ingestion = {
      getIndex: () =>
        chunksEmbedded === 0
          ? null
          : {
              version: 1,
              model: 'nomic-embed-text',
              createdAt: '2026-12-07T00:00:00.000Z',
              status: 'ready',
              chunks: Array.from({ length: chunksEmbedded }, (_, i) => ({
                id: `c${i}`,
                sourceFile: 'a.md',
                heading: 'h',
                content: 'x',
                embedding: [1],
              })),
            },
      getLastResult: () =>
        chunksEmbedded === 0
          ? {
              status: 'failed',
              message: 'sem ollama',
              indexPath: 'data/x.json',
            }
          : {
              status: 'ready',
              message: 'ok',
              indexPath: 'data/x.json',
            },
    } as unknown as KnowledgeIngestionService;

    const session = {
      getDbPath: () => './data/session.sqlite',
      ping: () =>
        opts.sqliteOk === false
          ? { ok: false, detail: 'closed' }
          : { ok: true },
    } as unknown as SessionService;

    return new HealthService(ollama, ingestion, session);
  }

  it('ready quando Ollama, índice e SQLite estão ok', async () => {
    const service = build({
      ollamaOk: true,
      chunksEmbedded: 2,
      sqliteOk: true,
    });
    const ready = await service.getReadiness();
    expect(ready.status).toBe('ready');
    expect(ready.checks.ollama.status).toBe('up');
    expect(ready.checks.index.chunksEmbedded).toBe(2);
    expect(ready.checks.sqlite.status).toBe('up');
  });

  it('degraded quando Ollama cai (app ainda sobe)', async () => {
    const service = build({
      ollamaOk: false,
      chunksEmbedded: 2,
      sqliteOk: true,
    });
    const ready = await service.getReadiness();
    expect(ready.status).toBe('degraded');
    expect(ready.checks.ollama.status).toBe('down');
  });
});
