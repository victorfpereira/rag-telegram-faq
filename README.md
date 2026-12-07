# RAG Telegram FAQ

[![CI](https://github.com/victorfpereira/rag-telegram-faq-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/victorfpereira/rag-telegram-faq-lab/actions/workflows/ci.yml)

Laboratório incremental de **assistente FAQ empresarial** com NestJS, Telegram, Ollama e RAG — espelho didático do padrão de docs dos labs [kafka-lab](https://github.com/victorfpereira/kafka-lab) e [rabbitmq-lab](https://github.com/victorfpereira/rabbitmq-lab).

Guia de estudo: [`docs/evolucao-assistente.md`](docs/evolucao-assistente.md).

> **Passo 3 (atual):** pergunta no Telegram → embedding → retrieve (cosseno) → Ollama chat → resposta com **citação** arquivo/seção; fallback se não houver contexto (limiar configurável).

## Passos do lab

| Passo | Tema | Doc | Estado |
|------:|------|-----|--------|
| 0 | Scaffold NestJS + docs + Docker + knowledge | [`passo-00-scaffold.md`](docs/passo-00-scaffold.md) | ✅ |
| 1 | Bot Telegram eco / comandos básicos | [`passo-01-telegram-basico.md`](docs/passo-01-telegram-basico.md) | ✅ |
| 2 | Ingestão `knowledge/` + embeddings | [`passo-02-ingestao-knowledge.md`](docs/passo-02-ingestao-knowledge.md) | ✅ |
| 3 | RAG + resposta com fonte / fallback | [`passo-03-rag-resposta.md`](docs/passo-03-rag-resposta.md) | ✅ |
| 4 | Sessão por usuário (SQLite) | [`passo-04-sessao-sqlite.md`](docs/passo-04-sessao-sqlite.md) | planejado |
| 5 | Observabilidade leve + CI | [`passo-05-observabilidade-ci.md`](docs/passo-05-observabilidade-ci.md) | planejado |
| 6† | WhatsApp como canal extra (futuro) | [`evolucao-assistente.md`](docs/evolucao-assistente.md) | futuro |

† Fora do MVP — Evolution API / Baileys só como evolução documentada.

## Stack

| Peça | Uso |
|------|-----|
| Node.js 22 + TypeScript | runtime |
| NestJS | app HTTP + módulos (`health`, `telegram`, `knowledge`, `rag`, `ollama`, `session`) |
| grammy | bot Telegram (long polling no lab) |
| Ollama | embeddings (`nomic-embed-text`) + chat (`llama3.2:1b` / `qwen2.5:1.5b`) |
| `knowledge/*.md` | base de conhecimento fictícia (Acme Demo) |
| Índice JSON | `data/embeddings-index.json` (passo 2) |
| RAG | cosseno + top-k + limiar + citação (passo 3) |
| SQLite | sessão por usuário (**passo 4**) |
| Docker Compose | serviços `app` + `ollama` |
| GitHub Actions | lint · build · test |

## Como subir

```bash
cp .env.example .env
# Defina TELEGRAM_BOT_TOKEN com o token do @BotFather (nunca commitar)
npm install
npm run start:dev
```

App em `http://localhost:3000` (ou `PORT` do `.env`). Sem token e/ou sem Ollama, o health sobe com warnings claros.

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

Reinicie a `app` após o pull para re-ingerir com embeddings.

## Smoke

```bash
curl -s http://localhost:3000/health
# {"status":"ok","service":"rag-telegram-faq","timestamp":"..."}
```

Com Ollama + modelos, o log de boot deve mencionar ingestão `[ready]` e existir `data/embeddings-index.json`.

Com `TELEGRAM_BOT_TOKEN` preenchido:

1. Abra o bot no Telegram e envie `/start` → boas-vindas (FAQ + citação).
2. Pergunte algo da base (ex.: preço do plano básico) → resposta + bloco `Fontes:`.
3. Pergunte algo fora da base → fallback “Não encontrei…”.

Variáveis úteis do passo 3: `RAG_TOP_K`, `RAG_MIN_SCORE`, `OLLAMA_CHAT_MODEL` (ver `.env.example` e [`passo-03-rag-resposta.md`](docs/passo-03-rag-resposta.md)).

Testes locais:

```bash
npm run lint
npm run build
npm test
npm run test:e2e
```

Cobertura: [`docs/cobertura-testes.md`](docs/cobertura-testes.md).

## Fluxo (atual — passo 3)

```text
Telegram (grammy)
  → NestJS RagService
  → embed(pergunta) + retrieve cosseno (knowledge index)
  → Ollama chat (modelo leve)
  → resposta com fonte | fallback | unavailable
```

Sessão SQLite entra no passo 4.

## Links

| Peça | URL / path |
|------|------------|
| Health | `GET :3000/health` |
| Ollama | `localhost:11434` |
| Knowledge | [`knowledge/`](knowledge/) |
| Índice embeddings | `data/embeddings-index.json` (gerado no boot) |
| Evolução | [`docs/evolucao-assistente.md`](docs/evolucao-assistente.md) |
| Passo 3 | [`docs/passo-03-rag-resposta.md`](docs/passo-03-rag-resposta.md) |
| Cobertura | [`docs/cobertura-testes.md`](docs/cobertura-testes.md) |

## CI

Badge no topo → workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

- Trigger: `push` / `pull_request` em `main` · `master` · `hom` · `dev`
- Jobs: `npm ci` → lint → build → unit → e2e

## Licença

UNLICENSED — lab de portfólio / estudo.
