import {
  buildRetrievalQuery,
  formatHistoryForPrompt,
  trimToWindow,
} from './session.history';
import type { ConversationTurn } from './session.types';

describe('session.history', () => {
  const history: ConversationTurn[] = [
    { role: 'user', content: 'Quanto custa o plano básico?' },
    {
      role: 'assistant',
      content:
        'O plano básico custa R$ 99/mês.\n\nFontes:\n- produtos.md › Linha Essencial',
    },
  ];

  describe('buildRetrievalQuery', () => {
    it('devolve a pergunta quando não há histórico', () => {
      expect(buildRetrievalQuery('Qual o horário?', [])).toBe(
        'Qual o horário?',
      );
    });

    it('enriquece perguntas curtas de seguimento com o último user', () => {
      const query = buildRetrievalQuery('E o preço do premium?', history);

      expect(query).toContain('Quanto custa o plano básico?');
      expect(query).toContain('E o preço do premium?');
    });

    it('não altera pergunta longa e autônoma', () => {
      const standalone =
        'Quais são os horários de atendimento da Acme Demo na semana?';
      expect(buildRetrievalQuery(standalone, history)).toBe(standalone);
    });
  });

  describe('formatHistoryForPrompt', () => {
    it('formata turnos role: content', () => {
      const text = formatHistoryForPrompt(history);
      expect(text).toContain('user: Quanto custa o plano básico?');
      expect(text).toContain('assistant: O plano básico custa R$ 99/mês.');
    });

    it('retorna vazio sem histórico', () => {
      expect(formatHistoryForPrompt([])).toBe('');
    });
  });

  describe('trimToWindow', () => {
    it('mantém só o final da janela', () => {
      expect(trimToWindow([1, 2, 3, 4, 5], 3)).toEqual([3, 4, 5]);
    });

    it('não corta se cabe na janela', () => {
      expect(trimToWindow([1, 2], 5)).toEqual([1, 2]);
    });
  });
});
