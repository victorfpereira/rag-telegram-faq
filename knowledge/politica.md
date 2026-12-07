# Política de atendimento e privacidade — Acme Demo Ltda

Documento fictício para o laboratório `rag-telegram-faq`.

## Princípios de resposta do assistente

1. Responder **somente** com base nos documentos recuperados da pasta `knowledge/`.
2. Citar a fonte (arquivo/seção) quando possível.
3. Se não houver trecho relevante, usar fallback explícito: *“Não encontrei essa informação na base de conhecimento.”*
4. Não inventar preços, prazos ou compromissos jurídicos.

## Dados do usuário (demo)

- No MVP Telegram, o identificador usado é o `chatId`.
- Histórico curto de sessão (passo 4) fica em SQLite local — sem envio a terceiros neste lab.
- Não solicite CPF, cartão ou senhas no chat.

## Cancelamento e reembolso (fictício)

- Cancelamento do plano mensal: até o último dia do ciclo corrente.
- Reembolso proporcional: apenas nos primeiros 7 dias da primeira contratação, mediante abertura de chamado.

## Canais oficiais

Para assuntos sensíveis (cobrança, dados pessoais), oriente o usuário a usar o e-mail `privacidade@acme-demo.example` — o bot é apenas FAQ.
