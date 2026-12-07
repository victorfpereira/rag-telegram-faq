import { Logger } from '@nestjs/common';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OllamaService } from '../ollama/ollama.service';
import { KnowledgeIngestionService } from './knowledge.ingestion.service';

describe('KnowledgeIngestionService', () => {
  let dir: string;
  let indexPath: string;
  let knowledgeDir: string;
  let warnSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'knowledge-ingest-'));
    knowledgeDir = join(dir, 'knowledge');
    indexPath = join(dir, 'data', 'embeddings-index.json');

    await mkdir(knowledgeDir, { recursive: true });
    await writeFile(
      join(knowledgeDir, 'faq.md'),
      `# FAQ Acme\n\nIntro.\n\n## Preços\n\nPlano Básico custa R$ 99.\n`,
      'utf8',
    );

    process.env.KNOWLEDGE_DIR = knowledgeDir;
    process.env.KNOWLEDGE_INDEX_PATH = indexPath;
    process.env.KNOWLEDGE_INGEST_ON_BOOT = 'false';

    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(async () => {
    warnSpy.mockRestore();
    logSpy.mockRestore();
    delete process.env.KNOWLEDGE_DIR;
    delete process.env.KNOWLEDGE_INDEX_PATH;
    delete process.env.KNOWLEDGE_INGEST_ON_BOOT;
    await rm(dir, { recursive: true, force: true });
  });

  function buildService(
    embedImpl: OllamaService['embed'],
  ): KnowledgeIngestionService {
    const ollama = {
      getEmbedModel: () => 'nomic-embed-text',
      embed: embedImpl,
    } as unknown as OllamaService;

    return new KnowledgeIngestionService(ollama);
  }

  it('ingere markdown, chama Ollama e grava índice JSON', async () => {
    const embed = jest.fn().mockResolvedValue([0.11, 0.22, 0.33]);

    const service = buildService(embed);
    const result = await service.ingest();

    expect(result.status).toBe('ready');
    expect(result.filesRead).toBe(1);
    expect(result.chunksTotal).toBeGreaterThan(0);
    expect(result.chunksEmbedded).toBe(result.chunksTotal);
    expect(embed).toHaveBeenCalled();
    expect(service.getChunkCount()).toBe(result.chunksTotal);

    const raw = await readFile(indexPath, 'utf8');
    const parsed = JSON.parse(raw) as {
      model: string;
      chunks: Array<{ embedding: number[] }>;
    };
    expect(parsed.model).toBe('nomic-embed-text');
    expect(parsed.chunks[0].embedding).toEqual([0.11, 0.22, 0.33]);
  });

  it('degrada com status failed quando Ollama retorna null (fail-fast)', async () => {
    const embed = jest.fn().mockResolvedValue(null);

    const service = buildService(embed);
    const result = await service.ingest();

    expect(result.status).toBe('failed');
    expect(result.chunksEmbedded).toBe(0);
    expect(embed).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalled();
  });

  it('não ingere no boot quando KNOWLEDGE_INGEST_ON_BOOT=false', async () => {
    const embed = jest.fn();
    const service = buildService(embed);

    await service.onModuleInit();

    expect(embed).not.toHaveBeenCalled();
    expect(service.getLastResult()).toBeNull();
  });
});
