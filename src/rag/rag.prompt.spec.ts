import {
  buildRagPrompt,
  FALLBACK_MESSAGE,
  flattenMarkdownTables,
  formatAnswerWithSources,
  looksLikeAbstention,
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
      content: [
        'Linha Essencial',
        '',
        '| SKU | Nome | Resumo | Preço sugerido |',
        '|-----|------|--------|----------------|',
        '| ACME-PLAN-BASIC | Plano Básico | FAQ | R$ 99/mês |',
      ].join('\n'),
      embedding: [1, 0],
    },
  },
];

describe('rag.prompt', () => {
  it('monta prompt com trechos numerados, few-shot e instrução de extrair', () => {
    const prompt = buildRagPrompt('Quanto custa o plano básico?', sources);

    expect(prompt).toContain('Extraia a resposta diretamente');
    expect(prompt).toContain(
      'Não diga que não sabe se o dado estiver nos trechos',
    );
    expect(prompt).toContain('### Trecho 1 (produtos.md › Linha Essencial)');
    expect(prompt).toContain('Plano Básico (ACME-PLAN-BASIC): R$ 99/mês');
    expect(prompt).toContain('Quanto custa o plano básico?');
    expect(prompt).toContain('Exemplo:');
    expect(prompt).not.toContain('### Histórico recente');
    expect(prompt).not.toContain('diga que não sabe.');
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

  it('anexa fontes arquivo › seção após resposta útil', () => {
    const text = formatAnswerWithSources(
      'O plano básico custa R$ 99/mês.',
      sources,
    );

    expect(text).toContain('O plano básico custa R$ 99/mês.');
    expect(text).toContain('Fontes:');
    expect(text).toContain('- produtos.md › Linha Essencial');
  });

  it('não anexa fontes quando a resposta é abstenção', () => {
    const text = formatAnswerWithSources('Não sei.', sources);

    expect(text).toBe('Não sei.');
    expect(text).not.toContain('Fontes:');
  });

  it('detecta abstenções comuns', () => {
    expect(looksLikeAbstention('Não sei.')).toBe(true);
    expect(looksLikeAbstention('Não encontrei essa informação.')).toBe(true);
    expect(looksLikeAbstention('O Plano Básico custa R$ 99/mês.')).toBe(false);
  });

  it('achata tabelas Markdown em linhas legíveis para modelo leve', () => {
    const flat = flattenMarkdownTables(sources[0].chunk.content);

    expect(flat).toContain('- Plano Básico (ACME-PLAN-BASIC): R$ 99/mês — FAQ');
    expect(flat).not.toContain('| SKU |');
  });

  it('expõe mensagens de fallback e unavailable', () => {
    expect(FALLBACK_MESSAGE).toContain('Não encontrei');
    expect(UNAVAILABLE_MESSAGE).toContain('Ollama');
  });
});
