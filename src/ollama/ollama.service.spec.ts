import { Logger } from '@nestjs/common';
import { OllamaService } from './ollama.service';

describe('OllamaService', () => {
  let service: OllamaService;
  let warnSpy: jest.SpyInstance;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.OLLAMA_BASE_URL = 'http://ollama.test:11434';
    process.env.OLLAMA_EMBED_MODEL = 'nomic-embed-text';
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    fetchSpy = jest.spyOn(global, 'fetch');
    service = new OllamaService();
  });

  afterEach(() => {
    warnSpy.mockRestore();
    fetchSpy.mockRestore();
    delete process.env.OLLAMA_BASE_URL;
    delete process.env.OLLAMA_EMBED_MODEL;
  });

  it('retorna o vetor quando /api/embeddings responde ok', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ embedding: [1, 2, 3] }),
    });

    await expect(service.embed('olá mundo')).resolves.toEqual([1, 2, 3]);
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://ollama.test:11434/api/embeddings',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('retorna null e avisa quando Ollama está fora', async () => {
    fetchSpy.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(service.embed('texto')).resolves.toBeNull();
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Ollama embeddings indisponível'),
    );
  });

  it('retorna null para texto vazio sem chamar fetch', async () => {
    await expect(service.embed('   ')).resolves.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('chat permanece stub no passo 2', async () => {
    await expect(service.chat('oi')).resolves.toContain('não implementado');
  });
});
