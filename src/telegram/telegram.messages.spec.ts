import {
  RESET_MESSAGE,
  THINKING_MESSAGE,
  WELCOME_MESSAGE,
} from './telegram.messages';

describe('telegram.messages', () => {
  describe('WELCOME_MESSAGE', () => {
    it('deve ser em português e mencionar FAQ / knowledge / reset', () => {
      expect(WELCOME_MESSAGE).toContain('Olá');
      expect(WELCOME_MESSAGE).toContain('/start');
      expect(WELCOME_MESSAGE).toContain('/reset');
      expect(WELCOME_MESSAGE).toContain('knowledge/');
      expect(WELCOME_MESSAGE.toLowerCase()).toContain('não sei');
      expect(WELCOME_MESSAGE.toLowerCase()).toContain('histórico');
    });
  });

  describe('THINKING_MESSAGE', () => {
    it('avisa que está consultando a base', () => {
      expect(THINKING_MESSAGE).toContain('Consultando');
    });
  });

  describe('RESET_MESSAGE', () => {
    it('confirma limpeza do histórico', () => {
      expect(RESET_MESSAGE.toLowerCase()).toContain('histórico');
      expect(RESET_MESSAGE.toLowerCase()).toContain('apagado');
    });
  });
});
