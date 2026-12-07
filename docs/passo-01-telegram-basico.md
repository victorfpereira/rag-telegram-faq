# Passo 1 — Bot Telegram eco / comandos básicos

## O que foi feito

1. **Integração `grammy` no módulo Nest `telegram`**
   - `TelegramService` implementa `OnModuleInit` / `OnModuleDestroy`.
   - Long polling via `bot.start()` (lab local sem HTTPS público).
   - Handlers: `/start` (boas-vindas em PT) e eco de texto com prefixo `eco: `.

2. **Token via env**
   - Lê `TELEGRAM_BOT_TOKEN` (já no `.env.example`).
   - Sem token: warning claro no log e **bot não inicia**; `GET /health` continua ok.
   - `dotenv/config` no `main.ts` para carregar `.env` no `npm run start:dev`.

3. **Testes unitários**
   - `telegram.messages.spec.ts` — formatação do eco e texto de boas-vindas.
   - `telegram.service.spec.ts` — ausência de token + handlers com Bot mockado.

4. **Fora deste passo**
   - Webhook, RAG, embeddings, sessão — passos 2+.

## Decisões tomadas

| Decisão | Por quê |
| --- | --- |
| **Long polling no lab** | Zero infra de HTTPS/tunnel; o bot funciona na máquina do desenvolvedor. Webhook fica documentado como caminho de produção. (**YAGNI**) |
| **Boot sem token** | CI e `docker compose` sobem health sem segredo; o warning deixa o gap óbvio. |
| **Prefixo `eco: `** | Deixa inequívoco no chat que a mensagem voltou do bot (smoke visual). |
| **Ignorar outros `/comandos` no eco** | Evita ecoar `/start` de novo via `message:text`; só o handler de comando responde. |
| **Helpers puros em `telegram.messages.ts`** | Teste sem I/O Telegram; service só orquestra grammy. (**SRP**) |

## Alternativas descartadas

| Alternativa | Por que não |
| --- | --- |
| Webhook já no passo 1 | Exige URL pública (ngrok etc.) e endpoint Nest; ruído para o primeiro contato com o canal. |
| Falhar o boot sem token | Quebraria CI/health e o smoke HTTP do passo 0. |
| Biblioteca `node-telegram-bot-api` | grammy é a escolha do glossário do lab (TS-first, middleware claro). |
| `@nestjs/config` completo | Overkill neste passo; `dotenv/config` basta para `.env` local. |

## Como inspecionar

```bash
cp .env.example .env
# cole o token do @BotFather em TELEGRAM_BOT_TOKEN=
npm install
npm run start:dev

# outro terminal — health ainda funciona
curl -s http://localhost:3000/health

# no Telegram: abra o bot → /start → envie "olá"
# esperados: boas-vindas em PT; resposta "eco: olá"
```

Sem token, o log deve conter algo como:

```text
TELEGRAM_BOT_TOKEN ausente ou vazio — bot Telegram não será iniciado.
```

## O que fica para o passo 2

Ingestão de `knowledge/*.md` + embeddings: [`passo-02-ingestao-knowledge.md`](passo-02-ingestao-knowledge.md).
