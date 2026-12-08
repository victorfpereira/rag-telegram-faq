# RAG Telegram FAQ Lab

[![CI](https://github.com/victorfpereira/rag-telegram-faq-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/victorfpereira/rag-telegram-faq-lab/actions/workflows/ci.yml)

Laboratório incremental de **assistente FAQ empresarial** com NestJS, Telegram, Ollama e RAG — espelho didático do padrão de docs dos labs [kafka-lab](https://github.com/victorfpereira/kafka-lab) e [rabbitmq-lab](https://github.com/victorfpereira/rabbitmq-lab).

Guia de estudo: [`docs/evolucao-assistente.md`](docs/evolucao-assistente.md) · cobertura: [`docs/cobertura-testes.md`](docs/cobertura-testes.md).

> **Passo 8 (atual):** diagnóstico do canal Telegram — logs de boot/falha com tip, `telegram` em `/ready` e `/metrics` (`up` \| `down` \| `disabled`), retry com backoff. Canal implementado continua sendo **Telegram**.

## Visão geral

Bot de FAQ da empresa fictícia **Acme Demo** que:

- responde **somente** com base em `knowledge/*.md` (RAG local via Ollama);
- **cita** arquivo/seção de origem;
- usa **fallback** explícito quando não há trecho relevante;
- mantém **histórico curto** por chat (SQLite) com `/reset`;
- expõe `/health`, `/ready` e `/metrics` e sobe **sem** token Telegram nem Ollama (modo degradado).

WhatsApp fica documentado em [`docs/passo-06-whatsapp.md`](docs/passo-06-whatsapp.md) — sem implementação neste repo.

## Arquitetura

```mermaid
flowchart LR
  U[Usuário Telegram] -->|long polling grammy| T[TelegramService]
  T --> S[SessionService SQLite]
  T --> R[RagService]
  R --> K[Índice embeddings JSON]
  R --> O[Ollama embed + chat]
  K -. boot ingestão .-> MD[knowledge/*.md]
  T --> M[Metrics + logs JSON]
  H[HTTP /health /ready /metrics] --> Nest[NestJS]
  Nest --- T
  Nest --- R
  Nest --- S
```

Fluxo textual:

```text
Telegram (grammy, chatId)
  → SessionService (janela SQLite)
  → embed(query ± histórico) → retrieve cosseno → Ollama chat
  → resposta + Fontes | fallback | unavailable
  → logs JSON (chatId, sem token/conteúdo)
HTTP /health · /ready (ollama·index·sqlite·telegram) · /metrics
```

## Pré-requisitos

| Requisito | Notas |
|-----------|--------|
| Node.js **22+** | `node:sqlite` (sessão); warning experimental é esperado |
| npm 10+ | lockfile commitado |
| Docker + Compose | demo `app` + `ollama` (opcional se rodar Ollama no host) |
| Token Telegram | [@BotFather](https://t.me/BotFather) → `/newbot` — **nunca** commitar |
| ~2–4 GB disco | modelos `nomic-embed-text` + `llama3.2:1b` |

## Quickstart (Docker Compose)

```bash
git clone https://github.com/victorfpereira/rag-telegram-faq-lab.git
cd rag-telegram-faq-lab
cp .env.example .env
# Edite TELEGRAM_BOT_TOKEN=... (só no .env local)

docker compose up -d --build
```

Baixe os modelos no container Ollama (primeira vez; demora conforme rede):

```bash
docker exec -it rag-telegram-faq-ollama ollama pull nomic-embed-text
docker exec -it rag-telegram-faq-ollama ollama pull llama3.2:1b
# opcional:
# docker exec -it rag-telegram-faq-ollama ollama pull qwen2.5:1.5b
# e no .env: OLLAMA_CHAT_MODEL=qwen2.5:1.5b
```

Reinicie a app para re-ingerir embeddings com os modelos já locais:

```bash
docker compose restart app
curl -s http://localhost:3000/ready | jq .
# checks.ollama=up, index com chunksEmbedded > 0, sqlite=up → status ready
```

Volumes: `ollama_data` (modelos) e `app_data` (`embeddings-index.json` + `session.sqlite`).

### Sem Docker (dev local)

```bash
cp .env.example .env
# Ollama no host em :11434 + pulls acima
npm install
npm run start:dev
```

Sem token e/ou sem Ollama: `/health` sobe, `/ready` fica `degraded`, logs JSON avisam — sem vazar segredo.

## Operações, endpoints e comandos

| Tipo | Nome | Descrição |
|------|------|-----------|
| HTTP | `GET /health` | Liveness — processo Nest no ar |
| HTTP | `GET /ready` | Readiness — Ollama · índice · SQLite · Telegram (`ready` \| `degraded`) |
| HTTP | `GET /metrics` | Contadores RAG + latência + estado `telegram` (JSON in-memory) |
| Bot | `/start` | Boas-vindas + instruções |
| Bot | `/reset` | Limpa histórico SQLite daquele `chatId` |
| Bot | texto livre | Pipeline RAG (thinking → resposta + fontes / fallback) |
| Compose | `app` | Nest em `:3000` (ou `PORT`) |
| Compose | `ollama` | API em `:11434` |
| Arquivo | `knowledge/*.md` | Base Acme Demo |
| Arquivo | `data/embeddings-index.json` | Índice (gitignored) |
| Arquivo | `data/session.sqlite` | Sessões (gitignored) |

## Variáveis de ambiente

Copie [`.env.example`](.env.example) → `.env`. Só placeholders no exemplo; **nunca** commitar `.env` nem tokens.

| Variável | Padrão | Uso |
|----------|--------|-----|
| `PORT` | `3000` | HTTP Nest |
| `NODE_ENV` | `development` | Afeta default de log |
| `LOG_LEVEL` | `log` | `error\|warn\|log\|debug\|verbose` |
| `TELEGRAM_BOT_TOKEN` | _(vazio)_ | Sem token → bot off, app sobe |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | No Compose: `http://ollama:11434` |
| `OLLAMA_CHAT_MODEL` | `llama3.2:1b` | Chat RAG |
| `OLLAMA_CHAT_TEMPERATURE` | `0.1` | Temperatura do generate (passo 7) |
| `OLLAMA_EMBED_MODEL` | `nomic-embed-text` | Embeddings |
| `OLLAMA_PORT` | `11434` | Publish Compose |
| `KNOWLEDGE_DIR` | `knowledge` | Markdown fonte |
| `KNOWLEDGE_INDEX_PATH` | `data/embeddings-index.json` | Índice |
| `KNOWLEDGE_INGEST_ON_BOOT` | `true` | `false` em testes/CI |
| `RAG_TOP_K` | `3` | Chunks no prompt |
| `RAG_MIN_SCORE` | `0.35` | Limiar cosseno |
| `RAG_SCORE_RATIO` | `0.95` | Corte relativo ao melhor score (passo 7; `1` desliga) |
| `SQLITE_PATH` | `./data/session.sqlite` | `:memory:` em testes |
| `SESSION_WINDOW_SIZE` | `8` | Mensagens por chat |

## Passos do lab

| Passo | Tema | Doc | Estado |
|------:|------|-----|--------|
| 0 | Scaffold NestJS + docs + Docker + CI | [`passo-00-scaffold.md`](docs/passo-00-scaffold.md) | ✅ |
| 1 | Bot Telegram eco / comandos básicos | [`passo-01-telegram-basico.md`](docs/passo-01-telegram-basico.md) | ✅ |
| 2 | Ingestão `knowledge/` + embeddings | [`passo-02-ingestao-knowledge.md`](docs/passo-02-ingestao-knowledge.md) | ✅ |
| 3 | RAG + resposta com fonte / fallback | [`passo-03-rag-resposta.md`](docs/passo-03-rag-resposta.md) | ✅ |
| 4 | Sessão por usuário (SQLite) | [`passo-04-sessao-sqlite.md`](docs/passo-04-sessao-sqlite.md) | ✅ |
| 5 | Observabilidade leve + CI | [`passo-05-observabilidade-ci.md`](docs/passo-05-observabilidade-ci.md) | ✅ |
| 6 | WhatsApp — desenho / decisões (sem código) | [`passo-06-whatsapp.md`](docs/passo-06-whatsapp.md) | ✅ doc |
| 7 | Ajuste prompt RAG (1B / ruído top-k / fontes) | [`passo-07-ajuste-prompt-rag.md`](docs/passo-07-ajuste-prompt-rag.md) | ✅ |
| 8 | Diagnóstico Telegram (logs, `/ready`, retry) | [`passo-08-diagnostico-telegram.md`](docs/passo-08-diagnostico-telegram.md) | ✅ |

Verificação manual do passo 7 (Ollama no host): `node scripts/verify-rag-prompt.mjs`.

Diagnóstico do canal (passo 8): `curl -s localhost:3000/ready | jq .checks.telegram` e `docker compose logs app`.

## Demo (conversa exemplo)

Com Ollama + modelos + `TELEGRAM_BOT_TOKEN`:

```text
Você:  /start
Bot:   Olá! Sou o bot de FAQ da Acme Demo.
       … Comandos: /start … /reset …

Você:  Qual o preço do plano básico?
Bot:   Consultando a base de conhecimento…
Bot:   O Plano Básico (ACME-PLAN-BASIC) tem preço sugerido de R$ 99/mês.
       …
       Fontes:
       - produtos.md › Linha Essencial

Você:  E o do premium?
Bot:   … (usa histórico: interpreta “premium” no contexto dos planos)
       Fontes: …
       # na base o nome é Plano Pro / Plus — o retrieve + histórico ajudam

Você:  Vocês fazem integração com Marte?
Bot:   Não encontrei essa informação na base de conhecimento.

Você:  /reset
Bot:   Histórico desta conversa apagado. Pode perguntar de novo do zero.
```

Smoke HTTP:

```bash
curl -s http://localhost:3000/health
curl -s http://localhost:3000/ready | jq .
curl -s http://localhost:3000/metrics | jq .
```

Testes:

```bash
npm run lint && npm run build && npm test && npm run test:e2e
```

## Stack

| Peça | Uso |
|------|-----|
| Node.js 22 + TypeScript | runtime (`node:sqlite`) |
| NestJS | HTTP + módulos |
| grammy | Telegram (long polling) |
| Ollama | embeddings + chat locais |
| `knowledge/*.md` | base Acme Demo |
| Índice JSON | embeddings (passo 2) |
| SQLite | sessão (passo 4) |
| Observabilidade | logs JSON + `/ready` + `/metrics` |
| Docker Compose | `app` + `ollama` |
| GitHub Actions | lint · build · unit · e2e |

## Roadmap

| Ideia | Notas |
|-------|--------|
| Adaptador WhatsApp (Cloud API) | Webhook + `sessionId` `wa:…` — ver [`passo-06-whatsapp.md`](docs/passo-06-whatsapp.md) |
| Twilio WhatsApp | Atalho managed; custo + vendor |
| Evolution / Baileys | POC rápida; trade-offs de ToS — **não** padrão deste lab |
| Templates / janela 24h | Só se houver mensagens proativas |
| Prometheus / OTel | Paridade mental com kafka-lab passo 8 — YAGNI no Nest lab |
| Webhook Telegram | Troca de polling em produção |

## Troubleshooting

| Sintoma | O que olhar | Ação típica |
|---------|-------------|-------------|
| Bot mudo; `/ready` com `telegram.down` + `ETIMEDOUT` | Rede do container → `api.telegram.org` | `docker compose logs app`; `getent hosts api.telegram.org` no container; no WSL: `wsl --shutdown` e `docker compose up -d` |
| `telegram.status=disabled` | Token vazio | Preencha `TELEGRAM_BOT_TOKEN` no `.env` (nunca commit) |
| Log / `/ready` com código **401** | Token inválido | Confira no [@BotFather](https://t.me/BotFather); reinicie a app |
| Código **409** | Outra instância no long polling | Pare duplicados (`docker compose ps` / outro `start:dev`); se precisar, `wsl --shutdown` ou revogue o token |
| `/ready` = `ready` mas sem bot | Esperado sem token | `disabled` **não** degrada sozinho; Ollama/índice/SQLite ok → `ready` |
| Só warning do SQLite nos logs | Nível de log / falha silenciosa antiga | A partir do passo 8: procure `telegram_bot_started` / `telegram_api_error` |

Comandos úteis (detalhes em [`docs/passo-08-diagnostico-telegram.md`](docs/passo-08-diagnostico-telegram.md)):

```bash
docker compose logs app --tail=100
curl -s http://localhost:3000/ready | jq .checks.telegram
curl -s http://localhost:3000/metrics | jq .telegram
# getMe no host (usa .env local — não cole o token em chats):
node -e "require('dotenv/config'); fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/getMe').then(r=>r.json()).then(console.log).catch(console.error)"
```

## CI

Badge no topo → [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

- Trigger: `push` / `pull_request` em `main` · `master` · `hom` · `dev`
- Cache npm · Node 22 · lint → build → unit (coverage summary) → e2e
- Envs: `KNOWLEDGE_INGEST_ON_BOOT=false`, `SQLITE_PATH=:memory:`, `LOG_LEVEL=error` (sem Ollama/token)

## Licença

UNLICENSED — lab de portfólio / estudo.
