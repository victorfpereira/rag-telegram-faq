import { Logger } from '@nestjs/common';
import { OllamaService } from './ollama.service';

describe('OllamaService', () => {
  let service: OllamaService;
  let warnSpy: jest.SpyInstance;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env.OLLAMA_BASE_URL = 'http://ollama.test:11434';
    process.env.OLLAMA_EMBED_MODEL = 'nomic-embed-text';
    process.env.OLLAMA_CHAT_MODEL = 'llama3.2:1b';
    process.env.OLLAMA_CHAT_TEMPERATURE = '0.1';
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    fetchSpy = jest.spyOn(global, 'fetch');
    service = new OllamaService();
  });

  afterEach(() => {
    warnSpy.mockRestore();
    fetchSpy.mockRestore();
    delete process.env.OLLAMA_BASE_URL;
    delete process.env.OLLAMA_EMBED_MODEL;
    delete process.env.OLLAMA_CHAT_MODEL;
    delete process.env.OLLAMA_CHAT_TEMPERATURE;
  });

  describe('ping', () => {
    it('retorna ok quando /api/tags responde', async () => {
      fetchSpy.mockResolvedValue({ ok: true });

      await expect(service.ping()).resolves.toMatchObject({ ok: true });
      expect(fetchSpy).toHaveBeenCalledWith(
        'http://ollama.test:11434/api/tags',
        expect.objectContaining({ method: 'GET' }),
      );
    });

    it('retorna ok=false quando Ollama está fora', async () => {
      fetchSpy.mockRejectedValue(new Error('ECONNREFUSED'));

      const result = await service.ping();
      expect(result.ok).toBe(false);
      expect(result.detail).toContain('ECONNREFUSED');
    });
  });

  describe('embed', () => {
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
  });

  describe('chat', () => {
    it('retorna o texto quando /api/generate responde ok', async () => {
      fetchSpy.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ response: '  resposta do modelo  ' }),
      });

      await expect(service.chat('prompt rag')).resolves.toBe(
        'resposta do modelo',
      );
      expect(fetchSpy).toHaveBeenCalledWith(
        'http://ollama.test:11434/api/generate',
        expect.objectContaining({ method: 'POST' }),
      );
      const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      const rawBody =
        typeof init.body === 'string' ? init.body : JSON.stringify(init.body);
      const body = JSON.parse(rawBody) as {
        model: string;
        stream: boolean;
        options?: { temperature?: number };
      };
      expect(body.model).toBe('llama3.2:1b');
      expect(body.stream).toBe(false);
      expect(body.options?.temperature).toBe(0.1);
    });

    it('retorna null quando Ollama chat está fora', async () => {
      fetchSpy.mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(service.chat('prompt')).resolves.toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Ollama chat indisponível'),
      );
    });

    it('retorna null para prompt vazio sem chamar fetch', async () => {
      await expect(service.chat('  ')).resolves.toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('expõe o modelo e a temperatura de chat configuráveis', () => {
      expect(service.getChatModel()).toBe('llama3.2:1b');
      expect(service.getChatTemperature()).toBe(0.1);
    });
  });
});
