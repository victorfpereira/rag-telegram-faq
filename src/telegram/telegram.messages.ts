/**
 * Textos e formatação das respostas do bot (puro — fácil de testar).
 */

export const WELCOME_MESSAGE = [
  'Olá! Sou o bot de FAQ da Acme Demo.',
  '',
  'Pergunte sobre produtos, horários ou políticas — respondo com base em knowledge/',
  'e cito o arquivo/seção de origem. Se não houver trecho relevante, eu digo que não sei.',
  'Guardo um histórico curto da conversa para perguntas de seguimento.',
  '',
  'Comandos:',
  '/start — esta mensagem de boas-vindas',
  '/reset — limpa o histórico desta conversa',
].join('\n');

export const THINKING_MESSAGE = 'Consultando a base de conhecimento…';

export const RESET_MESSAGE =
  'Histórico desta conversa apagado. Pode perguntar de novo do zero.';

export const RESET_MISSING_CHAT_MESSAGE =
  'Não consegui identificar o chat para limpar a sessão.';
