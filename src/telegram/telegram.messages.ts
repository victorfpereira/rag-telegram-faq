/**
 * Textos e formatação das respostas do bot (puro — fácil de testar).
 */

export const WELCOME_MESSAGE = [
  'Olá! Sou o bot de FAQ da Acme Demo.',
  '',
  'Neste passo eu só faço eco das suas mensagens.',
  'Envie um texto e eu devolvo com o prefixo "eco:".',
  '',
  'Comandos:',
  '/start — esta mensagem de boas-vindas',
].join('\n');

export const ECHO_PREFIX = 'eco: ';

/**
 * Formata a resposta de eco para uma mensagem de texto do usuário.
 * Retorna null se o texto estiver vazio após trim (não ecoar).
 */
export function formatEchoReply(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }
  return `${ECHO_PREFIX}${trimmed}`;
}
