import { chunkMarkdown } from './knowledge.chunker';

describe('chunkMarkdown', () => {
  it('retorna lista vazia para texto em branco', () => {
    expect(chunkMarkdown('vazio.md', '   \n  ')).toEqual([]);
  });

  it('gera um chunk por seção ## com heading e conteúdo', () => {
    const md = `# Título geral

Introdução curta.

## Seção A

Texto da seção A.

## Seção B

Texto da seção B.
`;

    const chunks = chunkMarkdown('politica.md', md);

    expect(chunks).toHaveLength(3);
    expect(chunks[0].heading).toBe('Título geral');
    expect(chunks[0].content).toContain('Introdução curta');
    expect(chunks[0].sourceFile).toBe('politica.md');
    expect(chunks[1].heading).toBe('Seção A');
    expect(chunks[1].content).toContain('Seção A');
    expect(chunks[1].content).toContain('Texto da seção A');
    expect(chunks[2].heading).toBe('Seção B');
    expect(chunks.every((c) => c.id.startsWith('politica:'))).toBe(true);
  });

  it('ignora seções sem corpo', () => {
    const md = `## Só título

## Com corpo

Olá.
`;
    const chunks = chunkMarkdown('x.md', md);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].heading).toBe('Com corpo');
  });

  it('ids são estáveis para o mesmo conteúdo', () => {
    const md = '## FAQ\n\nResposta.\n';
    const a = chunkMarkdown('faq.md', md);
    const b = chunkMarkdown('faq.md', md);
    expect(a[0].id).toBe(b[0].id);
  });
});
