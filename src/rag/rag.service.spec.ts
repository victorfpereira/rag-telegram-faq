import { Logger } from '@nestjs/common';
import type { KnowledgeIngestionService } from '../knowledge/knowledge.ingestion.service';
import type { KnowledgeIndex } from '../knowledge/knowledge.types';
import { MetricsService } from '../observability/metrics.service';
import type { OllamaService } from '../ollama/ollama.service';
import { FALLBACK_MESSAGE, UNAVAILABLE_MESSAGE } from './rag.prompt';
import { RagService } from './rag.service';

describe('RagService', () => {
  let warnSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;
  let metrics: MetricsService;

  beforeEach(() => {
    process.env.RAG_TOP_K = '2';
    process.env.RAG_MIN_SCORE = '0.5';
    process.env.RAG_SCORE_RATIO = '0.95';
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    metrics = new MetricsService();
  });

  afterEach(() => {
    warnSpy.mockRestore();
    logSpy.mockRestore();
    delete process.env.RAG_TOP_K;
    delete process.env.RAG_MIN_SCORE;
    delete process.env.RAG_SCORE_RATIO;
  });

  function buildService(opts: {
    index: KnowledgeIndex | null;
    embed?: OllamaService['embed'];
    chat?: OllamaService['chat'];
  }): RagService {
    const ingestion = {
      getIndex: () => opts.index,
      getChunkCount: () => opts.index?.chunks.length ?? 0,
    } as unknown as KnowledgeIngestionService;

    const ollama = {
      embed: opts.embed ?? jest.fn().mockResolvedValue([1, 0, 0]),
      chat:
        opts.chat ??
        jest.fn().mockResolvedValue('Resposta gerada pelo modelo.'),
    } as unknown as OllamaService;

    return new RagService(ingestion, ollama, metrics);
  }

  const readyIndex: KnowledgeIndex = {
    version: 1,
    model: 'nomic-embed-text',
    createdAt: '2026-12-07T00:00:00.000Z',
    status: 'ready',
    chunks: [
      {
        id: 'produtos.md#linha-essencial',
        sourceFile: 'produtos.md',
        heading: 'Linha Essencial',
        content: 'Plano Básico custa R$ 99/mês.',
        embedding: [1, 0, 0],
      },
      {
        id: 'horarios.md#atendimento',
        sourceFile: 'horarios.md',
        heading: 'Atendimento',
        content: 'Segunda a sexta, 9h às 18h.',
        embedding: [0, 1, 0],
      },
    ],
  };

  it('responde com citação quando há contexto relevante', async () => {
    const service = buildService({ index: readyIndex });
    const result = await service.answer('Quanto custa o plano básico?');

    expect(result.kind).toBe('ok');
    expect(result.text).toContain('Resposta gerada pelo modelo.');
    expect(result.text).toContain('Fontes:');
    expect(result.text).toContain('produtos.md › Linha Essencial');
    expect(result.sources).toHaveLength(1);
  });

  it('usa histórico para enriquecer o embed em pergunta de seguimento', async () => {
    const embed = jest.fn().mockResolvedValue([1, 0, 0]);
    const chat = jest.fn().mockResolvedValue('Resposta com contexto.');
    const service = buildService({ index: readyIndex, embed, chat });

    await service.answer('E o preço?', {
      history: [
        { role: 'user', content: 'Quanto custa o plano básico?' },
        { role: 'assistant', content: 'R$ 99/mês' },
      ],
    });

    expect(embed).toHaveBeenCalledWith(
      expect.stringContaining('Quanto custa o plano básico?'),
    );
    expect(embed).toHaveBeenCalledWith(expect.stringContaining('E o preço?'));
    expect(chat).toHaveBeenCalledWith(
      expect.stringContaining('### Histórico recente'),
    );
  });

  it('faz fallback quando nenhum chunk passa do limiar', async () => {
    const service = buildService({
      index: readyIndex,
      embed: jest.fn().mockResolvedValue([0, 0, 1]),
    });

    const result = await service.answer('assunto fora da base');

    expect(result.kind).toBe('fallback');
    expect(result.text).toBe(FALLBACK_MESSAGE);
    expect(result.sources).toEqual([]);
  });

  it('retorna unavailable sem índice utilizável', async () => {
    const service = buildService({
      index: {
        ...readyIndex,
        chunks: readyIndex.chunks.map((chunk) => ({
          ...chunk,
          embedding: [],
        })),
      },
    });

    const result = await service.answer('qualquer coisa');

    expect(result.kind).toBe('unavailable');
    expect(result.text).toBe(UNAVAILABLE_MESSAGE);
  });

  it('retorna unavailable quando embed da pergunta falha', async () => {
    const service = buildService({
      index: readyIndex,
      embed: jest.fn().mockResolvedValue(null),
    });

    const result = await service.answer('pergunta');

    expect(result.kind).toBe('unavailable');
    expect(result.text).toBe(UNAVAILABLE_MESSAGE);
  });

  it('retorna unavailable quando chat falha após retrieve', async () => {
    const service = buildService({
      index: readyIndex,
      chat: jest.fn().mockResolvedValue(null),
    });

    const result = await service.answer('Quanto custa o plano básico?');

    expect(result.kind).toBe('unavailable');
    expect(result.sources.length).toBeGreaterThan(0);
  });

  it('lê topK, minScore e scoreRatio das envs', () => {
    const service = buildService({ index: readyIndex });
    expect(service.getTopK()).toBe(2);
    expect(service.getMinScore()).toBe(0.5);
    expect(service.getScoreRatio()).toBe(0.95);
  });

  it('omite fontes quando o chat abstém mesmo com retrieve ok', async () => {
    const service = buildService({
      index: readyIndex,
      chat: jest.fn().mockResolvedValue('Não sei.'),
    });

    const result = await service.answer('Quanto custa o plano básico?');

    expect(result.kind).toBe('ok');
    expect(result.text).toBe('Não sei.');
    expect(result.text).not.toContain('Fontes:');
    expect(result.sources.length).toBeGreaterThan(0);
  });

  it('registra métricas de pergunta/latência', async () => {
    const service = buildService({ index: readyIndex });
    await service.answer('Quanto custa o plano básico?');
    const snap = metrics.snapshot();
    expect(snap.rag.questionsTotal).toBe(1);
    expect(snap.rag.answersOk).toBe(1);
    expect(snap.rag.latency.count).toBe(1);
  });
});
