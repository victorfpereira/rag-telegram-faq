import {
  ECHO_PREFIX,
  formatEchoReply,
  WELCOME_MESSAGE,
} from './telegram.messages';

describe('telegram.messages', () => {
  describe('WELCOME_MESSAGE', () => {
    it('deve ser em português e mencionar /start', () => {
      expect(WELCOME_MESSAGE).toContain('Olá');
      expect(WELCOME_MESSAGE).toContain('/start');
      expect(WELCOME_MESSAGE).toContain('eco');
    });
  });

  describe('formatEchoReply', () => {
    it('deve prefixar o texto com eco:', () => {
      expect(formatEchoReply('olá mundo')).toBe(`${ECHO_PREFIX}olá mundo`);
    });

    it('deve fazer trim antes de ecoar', () => {
      expect(formatEchoReply('  hi  ')).toBe(`${ECHO_PREFIX}hi`);
    });

    it('deve retornar null para texto vazio', () => {
      expect(formatEchoReply('')).toBeNull();
      expect(formatEchoReply('   ')).toBeNull();
    });
  });
});
