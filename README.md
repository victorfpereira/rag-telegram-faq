# RAG Telegram FAQ

[![CI](https://github.com/victorfpereira/rag-telegram-faq-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/victorfpereira/rag-telegram-faq-lab/actions/workflows/ci.yml)

Laboratório incremental de **assistente FAQ empresarial** com NestJS, Telegram, Ollama e RAG — espelho didático do padrão de docs dos labs [kafka-lab](https://github.com/victorfpereira/kafka-lab) e [rabbitmq-lab](https://github.com/victorfpereira/rabbitmq-lab).

Guia de estudo: [`docs/evolucao-assistente.md`](docs/evolucao-assistente.md).

> **Passo 5 (atual):** logs JSON com correlação por `chatId`, `GET /ready` (Ollama · índice · SQLite), `GET /metrics` e CI reforçada — app sobe sem Ollama/token.

## Passos do lab

| Passo | Tema | Doc | Estado |
|------:|------|-----|--------|
| 0 | Scaffold NestJS + docs + Docker + CI | [`passo-00-scaffold.md`](docs/passo-00-scaffold.md) | ✅ |
| 1 | Bot Telegram eco / comandos básicos | [`passo-01-telegram-basico.md`](docs/passo-01-telegram-basico.md) | ✅ |
| 2 | Ingestão `knowledge/` + embeddings | [`passo-02-ingestao-knowledge.md`](docs/passo-02-ingestao-knowledge.md) | ✅ |
| 3 | RAG + resposta com fonte / fallback | [`passo-03-rag-resposta.md`](docs/passo-03-rag-resposta.md) | ✅ |
| 4 | Sessão por usuário (SQLite) | [`passo-04-sessao-sqlite.md`](docs/passo-04-sessao-sqlite.md) | ✅ |
| 5 | Observabilidade leve + CI | [`passo-05-observabilidade-ci.md`](docs/passo-05-observabilidade-ci.md) | ✅ |
| 6† | WhatsApp como canal extra (futuro) | [`evolucao-assistente.md`](docs/evolucao-assistente.md) | futuro |

† Fora do MVP — Evolution API / Baileys só como evolução documentada.

## Stack

| Peça | Uso |
|------|-----|
| Node.js 22 + TypeScript | runtime (`node:sqlite` para sessão) |
| NestJS | app HTTP + módulos (`health`, `observability`, `telegram`, `knowledge`, `rag`, `ollama`, `session`) |
| grammy | bot Telegram (long polling no lab) |
| Ollama | embeddings (`nomic-embed-text`) + chat (`llama3.2:1b` / `qwen2.5:1.5b`) |
| `knowledge/*.md` | base de conhecimento fictícia (Acme Demo) |
| Índice JSON | `data/embeddings-index.json` (passo 2; **não** migrado para SQLite) |
| RAG | cosseno + top-k + limiar + citação (passo 3) |
| SQLite | sessão por `chatId` + `/reset` (passo 4) |
| Observabilidade | logs JSON + `/ready` + `/metrics` (passo 5) |
| Docker Compose | serviços `app` + `ollama`; volume `app_data` (índice + `session.sqlite`) |
| GitHub Actions | lint · build · unit · e2e · cache npm |

## Como subir

```bash
cp .env.example .env
# Defina TELEGRAM_BOT_TOKEN com o token do @BotFather (nunca commitar)
# Opcional: LOG_LEVEL=debug
npm install
npm run start:dev
```

App em `http://localhost:3000` (ou `PORT` do `.env`). Sem token e/ou sem Ollama, `/health` sobe, `/ready` reporta `degraded` e o log JSON avisa — sem vazar token.

### Docker Compose

```bash
cp .env.example .env
docker compose up -d --build
```

Ollama sobe em `:11434`. Puxar modelos:

```bash
docker exec -it rag-telegram-faq-ollama ollama pull nomic-embed-text
docker exec -it rag-telegram-faq-ollama ollama pull llama3.2:1b
# opcional: OLLAMA_CHAT_MODEL=qwen2.5:1.5b
# docker exec -it rag-telegram-faq-ollama ollama pull qwen2.5:1.5b
```

Reinicie a `app` após o pull para re-ingerir com embeddings. O volume `app_data` persiste `embeddings-index.json` e `session.sqlite`.

## Smoke

```bash
curl -s http://localhost:3000/health
# {"status":"ok","service":"rag-telegram-faq","timestamp":"..."}

curl -s http://localhost:3000/ready | jq .
# checks: ollama, index, sqlite → status ready|degraded

curl -s http://localhost:3000/metrics | jq .
# contadores RAG + latência
```

Com Ollama + modelos, o log de boot deve mencionar ingestão `[ready]` e existir `data/embeddings-index.json`. Sessão: log `Sessão SQLite pronta` + `data/session.sqlite`.

Com `TELEGRAM_BOT_TOKEN` preenchido:

1. Abra o bot no Telegram e envie `/start` → boas-vindas (FAQ + histórico + `/reset`).
2. Pergunte algo da base (ex.: preço do plano básico) → resposta + bloco `Fontes:`.
3. Faça um seguimento curto (ex.: `E o do premium?`) → usa o histórico da sessão.
4. `/reset` → limpa o histórico daquele chat.
5. Pergunte algo fora da base → fallback “Não encontrei…”.
6. Confira `/metrics` e linhas JSON com o mesmo `chatId` (sem o texto da pergunta).

Variáveis úteis: `LOG_LEVEL`, `RAG_TOP_K`, `RAG_MIN_SCORE`, `OLLAMA_CHAT_MODEL`, `SQLITE_PATH`, `SESSION_WINDOW_SIZE` (ver `.env.example` e [`passo-05-observabilidade-ci.md`](docs/passo-05-observabilidade-ci.md)).

Testes locais:

```bash
npm run lint
npm run build
npm test
npm run test:e2e
```

Cobertura: [`docs/cobertura-testes.md`](docs/cobertura-testes.md).

## Fluxo (atual — passo 5)

```text
Telegram (grammy, chatId)
  → correlação ALS + SessionService (SQLite)
  → RagService (embed±histórico → retrieve → chat) + MetricsService
  → resposta com fonte | fallback | unavailable
  → logs JSON (sem token/conteúdo)
HTTP /health · /ready · /metrics
```

## Links

| Peça | URL / path |
|------|------------|
| Health (liveness) | `GET :3000/health` |
| Readiness | `GET :3000/ready` |
| Métricas | `GET :3000/metrics` |
| Ollama | `localhost:11434` |
| Knowledge | [`knowledge/`](knowledge/) |
| Índice embeddings | `data/embeddings-index.json` (gerado no boot) |
| Sessão SQLite | `data/session.sqlite` (volume `app_data` no Compose) |
| Evolução | [`docs/evolucao-assistente.md`](docs/evolucao-assistente.md) |
| Passo 5 | [`docs/passo-05-observabilidade-ci.md`](docs/passo-05-observabilidade-ci.md) |
| Cobertura | [`docs/cobertura-testes.md`](docs/cobertura-testes.md) |

## CI

Badge no topo → workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

- Trigger: `push` / `pull_request` em `main` · `master` · `hom` · `dev`
- Cache npm via `actions/setup-node`
- Jobs: `npm ci` → lint → build → unit (+ coverage summary) → e2e
- Envs: `KNOWLEDGE_INGEST_ON_BOOT=false`, `SQLITE_PATH=:memory:`, `LOG_LEVEL=error` (sem Ollama/token)

## Licença

UNLICENSED — lab de portfólio / estudo.
