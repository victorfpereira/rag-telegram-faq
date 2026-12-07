import {
  buildRagPrompt,
  FALLBACK_MESSAGE,
  formatAnswerWithSources,
  UNAVAILABLE_MESSAGE,
} from './rag.prompt';
import type { RetrievedChunk } from './rag.types';

const sources: RetrievedChunk[] = [
  {
    score: 0.9,
    chunk: {
      id: 'produtos.md#linha-essencial',
      sourceFile: 'produtos.md',
      heading: 'Linha Essencial',
      content: 'Plano Básico R$ 99/mês',
      embedding: [1, 0],
    },
  },
];

describe('rag.prompt', () => {
  it('monta prompt com contexto, pergunta e instruções em PT', () => {
    const prompt = buildRagPrompt('Quanto custa o plano básico?', sources);

    expect(prompt).toContain('APENAS os trechos');
    expect(prompt).toContain('fonte=produtos.md');
    expect(prompt).toContain('seção=Linha Essencial');
    expect(prompt).toContain('Plano Básico R$ 99/mês');
    expect(prompt).toContain('Quanto custa o plano básico?');
    expect(prompt).not.toContain('### Histórico recente');
  });

  it('inclui histórico recente quando fornecido', () => {
    const prompt = buildRagPrompt('E o premium?', sources, [
      { role: 'user', content: 'Fale do plano básico' },
      { role: 'assistant', content: 'O básico custa R$ 99.' },
    ]);

    expect(prompt).toContain('### Histórico recente');
    expect(prompt).toContain('user: Fale do plano básico');
    expect(prompt).toContain('assistant: O básico custa R$ 99.');
    expect(prompt).toContain('E o premium?');
  });

  it('anexa fontes arquivo › seção após a resposta', () => {
    const text = formatAnswerWithSources(
      'O plano básico custa R$ 99/mês.',
      sources,
    );

    expect(text).toContain('O plano básico custa R$ 99/mês.');
    expect(text).toContain('Fontes:');
    expect(text).toContain('- produtos.md › Linha Essencial');
  });

  it('expõe mensagens de fallback e unavailable', () => {
    expect(FALLBACK_MESSAGE).toContain('Não encontrei');
    expect(UNAVAILABLE_MESSAGE).toContain('Ollama');
  });
});
