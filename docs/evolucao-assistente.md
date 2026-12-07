# Evolução do Assistente FAQ (NestJS + Telegram + Ollama + RAG)

Guia incremental do que vamos construir neste lab: conceitos, ordem das mudanças e decisões.

Espelho didático da estrutura dos labs [kafka-lab](https://github.com/victorfpereira/kafka-lab) e [rabbitmq-lab](https://github.com/victorfpereira/rabbitmq-lab), com **bot Telegram + RAG + Ollama** no lugar de mensageria.

Operação (subir, smoke, links): ver [`README.md`](../README.md).

---

## 1. Objetivo

Aprender um assistente de FAQ empresarial em **Node.js / TypeScript / NestJS**, partindo de um bot Telegram simples até:

- respostas baseadas só na base de conhecimento (`knowledge/*.md`)
- RAG (retrieve → prompt → LLM local via Ollama)
- sessão por usuário (SQLite)
- fallback explícito quando não houver trecho relevante
- Docker Compose para demo de portfólio
- CI no GitHub Actions
- (futuro) canal WhatsApp como evolução documentada

---

## 2. Conceitos (glossário)

| Termo | O que é |
| --- | --- |
| **Bot Telegram** | App que recebe updates (mensagens) e responde via Bot API. |
| **grammy** | Framework TypeScript para bots Telegram. |
| **Ollama** | Runtime local de LLMs; expõe HTTP para chat/embeddings. |
| **Modelo leve** | LLM pequeno (`llama3.2:1b` / `qwen2.5:1.5b`) para demo em máquina comum. |
| **RAG** | Retrieval-Augmented Generation: busca trechos relevantes e só então gera a resposta. |
| **Embedding** | Vetor numérico que representa o significado de um texto. |
| **Chunk** | Pedaço de documento indexado (ex.: seção de um `.md`). |
| **Base de conhecimento** | Pasta `knowledge/` com Markdown da “empresa” fictícia. |
| **Fallback** | Resposta padrão quando a busca não encontra trecho útil. |
| **Sessão** | Histórico curto por `chatId` (SQLite). |

Fluxo mental deste lab: **Telegram → NestJS → retrieve(docs) → Ollama → resposta (+ fonte)**.

---

## 3. Linha do tempo

### Passo 0 — Scaffold NestJS + docs ✅

Detalhes: [`passo-00-scaffold.md`](passo-00-scaffold.md).

- NestJS + TypeScript, Docker Compose (app + Ollama), `knowledge/` de exemplo
- README no estilo dos labs + este guia de evolução
- Health HTTP; módulos stub (`telegram`, `rag`, `ollama`, `session`)
- Ainda sem bot real nem RAG

### Passo 1 — Bot Telegram eco / comandos básicos ✅

Detalhes: [`passo-01-telegram-basico.md`](passo-01-telegram-basico.md).

- Token via env, `grammy`, `/start` e eco de mensagem (long polling)
- Health HTTP preservado; sem token a app sobe com warning

### Passo 2 — Ingestão da base `knowledge/` ✅

Detalhes: [`passo-02-ingestao-knowledge.md`](passo-02-ingestao-knowledge.md).

- Ler `.md`, chunking por `##`, embeddings (Ollama `nomic-embed-text`)
- Índice local em JSON (`data/embeddings-index.json`); boot sem Ollama com warning

### Passo 3 — RAG + resposta com fonte

Placeholder: [`passo-03-rag-resposta.md`](passo-03-rag-resposta.md).

- Retrieve top-k → prompt restrito à base → Ollama chat
- Citar arquivo/seção; fallback “não encontrei na base”

### Passo 4 — Sessão por usuário (SQLite)

Placeholder: [`passo-04-sessao-sqlite.md`](passo-04-sessao-sqlite.md).

- Histórico curto por `chatId`; limpar com `/reset`

### Passo 5 — Observabilidade leve + CI

Placeholder: [`passo-05-observabilidade-ci.md`](passo-05-observabilidade-ci.md).

- Logs estruturados, health, workflow GitHub Actions
- Doc de cobertura quando houver testes

### Passo 6 (futuro) — WhatsApp como canal extra

- Documentar Evolution API / Baileys como próximo passo; fora do MVP

---

## 4. Mapa rápido do estado atual

```text
[passo 2]
Telegram (grammy, long polling) → /start + eco
HTTP GET /health → NestJS
knowledge/*.md → chunk ## → Ollama embed → data/embeddings-index.json
módulos: knowledge (ingestão) | rag (stub answer) | ollama | session (stub)
Docker Compose = app + Ollama
```

**Estado hoje:** Passo 2 — ingestão + embeddings locais. Retrieve/chat no passo 3.

---

## 5. Por que essa ordem?

1. **Scaffold + docs** — igual aos labs: repo legível desde o dia 1.
2. **Bot mínimo** — ver o canal funcionando antes de IA.
3. **Ingestão** — a qualidade do RAG depende da base, não do modelo.
4. **RAG + fallback** — o diferencial de portfólio (não é chatbot genérico).
5. **Sessão** — UX mínima sem complicar.
6. **CI / observabilidade** — padrão dos labs de mensageria.
7. **WhatsApp** — só depois, como evolução consciente.

Cada passo deve manter o anterior funcionando; o projeto é um laboratório incremental, não um big-bang.

---

## 6. Referência de estrutura (espelho dos labs)

| Peça | Papel |
|------|--------|
| `README.md` | Operação, stack, smoke, tabela de passos |
| `docs/evolucao-assistente.md` | Este índice (conceitos + linha do tempo) |
| `docs/passo-XX-*.md` | Um passo: o que foi feito, decisões, alternativas, como inspecionar |
| `docs/cobertura-testes.md` | Quando houver suite (como nos labs) |
| `knowledge/*.md` | Base de conhecimento da “empresa” |
