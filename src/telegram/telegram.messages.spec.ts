import { THINKING_MESSAGE, WELCOME_MESSAGE } from './telegram.messages';

describe('telegram.messages', () => {
  describe('WELCOME_MESSAGE', () => {
    it('deve ser em português e mencionar FAQ / knowledge', () => {
      expect(WELCOME_MESSAGE).toContain('Olá');
      expect(WELCOME_MESSAGE).toContain('/start');
      expect(WELCOME_MESSAGE).toContain('knowledge/');
      expect(WELCOME_MESSAGE.toLowerCase()).toContain('não sei');
    });
  });

  describe('THINKING_MESSAGE', () => {
    it('avisa que está consultando a base', () => {
      expect(THINKING_MESSAGE).toContain('Consultando');
    });
  });
});
