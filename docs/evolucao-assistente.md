# Evolução do Assistente FAQ (NestJS + Telegram + Ollama + RAG)

Guia incremental do que construímos neste lab: conceitos, ordem das mudanças e decisões.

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
- observabilidade leve (logs, readiness, métricas)
- evolução **documentada** para WhatsApp (adaptador de canal; sem código no MVP)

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
| **Readiness** | Probe que reporta se dependências (Ollama, índice, SQLite) estão utilizáveis. |
| **Correlação** | Campo (`chatId`) que amarra logs de uma conversa sem expor o texto. |
| **Adaptador de canal** | Borda que traduz updates de um messenger → `sessionId` + texto e envia a reply (Telegram hoje; WhatsApp no desenho do passo 6). |
| **Webhook** | HTTP público que recebe eventos (ex.: WhatsApp Cloud API); contraste com long polling do Telegram. |

Fluxo mental deste lab: **Telegram → sessão → NestJS → retrieve(docs) → Ollama → resposta (+ fonte)** + **logs/métricas/ready**.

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

### Passo 3 — RAG + resposta com fonte ✅

Detalhes: [`passo-03-rag-resposta.md`](passo-03-rag-resposta.md).

- Retrieve top-k (cosseno) → prompt restrito à base → Ollama chat (`OLLAMA_CHAT_MODEL`)
- Citar arquivo/seção (anexo determinístico); fallback / unavailable configuráveis (`RAG_MIN_SCORE`, `RAG_TOP_K`)

### Passo 4 — Sessão por usuário (SQLite) ✅

Detalhes: [`passo-04-sessao-sqlite.md`](passo-04-sessao-sqlite.md).

- Histórico curto por `chatId` (`node:sqlite`); janela `SESSION_WINDOW_SIZE`; `/reset`
- Histórico no retrieve (seguimentos) e no prompt; embeddings **permanecem em JSON**

### Passo 5 — Observabilidade leve + CI ✅

Detalhes: [`passo-05-observabilidade-ci.md`](passo-05-observabilidade-ci.md).

- Logs JSON (`LOG_LEVEL`, correlação `chatId`, sem token/conteúdo)
- `GET /ready` (Ollama + índice + SQLite) e `GET /metrics`
- CI: lint · build · unit · e2e · cache npm
- Doc de cobertura: [`cobertura-testes.md`](cobertura-testes.md)

### Passo 6 — WhatsApp como canal extra (desenho) ✅

Detalhes: [`passo-06-whatsapp.md`](passo-06-whatsapp.md).

- Cloud API, webhook, custos/burocracia; adaptador na borda reusando RAG/sessão
- Alternativas Twilio / Baileys / Evolution e trade-offs — **sem implementar** o canal
- README de portfólio (Mermaid, Compose, demo, roadmap)

### Passo 7 — Ajuste de prompt RAG (modelo leve) ✅

Detalhes: [`passo-07-ajuste-prompt-rag.md`](passo-07-ajuste-prompt-rag.md).

- Sintoma: retrieve ok + “Não sei.” + Fontes (ruído `politica.md` no top-k)
- Prompt/few-shot + tabelas achatadas + `RAG_SCORE_RATIO` + temperatura baixa
- Não listar fontes em abstenção; script `scripts/verify-rag-prompt.mjs`

### Passo 8 — Diagnóstico do canal Telegram ✅

Detalhes: [`passo-08-diagnostico-telegram.md`](passo-08-diagnostico-telegram.md).

- Sintoma real: ETIMEDOUT até `api.telegram.org`, bot mudo, `/ready` ainda `ready`
- Logs de boot (`getMe`/username) e falhas 401/409/rede com `cause` + tip
- `checks.telegram` em `/ready` e espelho em `/metrics` (`up` \| `down` \| `disabled`)
- Retry com backoff sem derrubar a app; token ausente não degrada sozinho

---

## 4. Mapa rápido do estado atual

```text
[passo 8 — diagnóstico Telegram]
Telegram (grammy) → status up|down|disabled + lastPollOkAt/lastError
  → chatId + pergunta
  → SessionService (SQLite, janela)
  → embed(query±histórico) → retrieve cosseno (minScore + topK + scoreRatio)
  → prompt (tabelas achatadas, few-shot) → Ollama chat (temp baixa)
  → resposta + Fontes (omitidas se abstenção) | fallback | unavailable
  → append turnos | /reset limpa
  → MetricsService + logs JSON (chatId; telegram_api_error com tip)
HTTP GET /health · /ready (inclui telegram) · /metrics (inclui telegram)
knowledge/*.md → embeddings → data/embeddings-index.json
Docker Compose = app + Ollama
CI = lint · build · unit · e2e (sem Ollama/token)
WhatsApp = só documentação (passo 6)
```

**Estado hoje:** Passo 8 — diagnosticabilidade do canal Telegram (logs + readiness). Pipeline RAG permanece o do passo 7.

---

## 5. Por que essa ordem?

1. **Scaffold + docs** — igual aos labs: repo legível desde o dia 1.
2. **Bot mínimo** — ver o canal funcionando antes de IA.
3. **Ingestão** — a qualidade do RAG depende da base, não do modelo.
4. **RAG + fallback** — o diferencial de portfólio (não é chatbot genérico).
5. **Sessão** — UX mínima sem complicar.
6. **CI / observabilidade** — padrão dos labs de mensageria.
7. **WhatsApp (desenho)** — evolução consciente de canal, sem misturar Meta no MVP.
8. **Calibrar prompt/retrieve no 1B** — só depois do pipeline existir: medir sintoma real e corrigir com evidência.
9. **Diagnosticar o canal** — depois que o bot “funciona”, tornar falhas de rede/token/409 visíveis (logs + `/ready`).

Cada passo deve manter o anterior funcionando; o projeto é um laboratório incremental, não um big-bang.

---

## 6. Referência de estrutura (espelho dos labs)

| Peça | Papel |
|------|--------|
| `README.md` | Operação, stack, smoke, tabela de passos, demo, roadmap |
| `docs/evolucao-assistente.md` | Este índice (conceitos + linha do tempo) |
| `docs/passo-XX-*.md` | Um passo: o que foi feito, decisões, alternativas, como inspecionar |
| `docs/cobertura-testes.md` | Suite Jest: o que cobre, gaps, como rodar |
| `knowledge/*.md` | Base de conhecimento da “empresa” |
