# Cobertura de testes (rag-telegram-faq-lab)

## Stack

| Camada | Ferramenta |
|--------|------------|
| Unitários | **Jest** + `@nestjs/testing` (mocks de providers / `fetch`) |
| E2E HTTP | Jest + Supertest (`test/app.e2e-spec.ts`) |
| Cobertura | `npm run test:cov` → `coverage/lcov-report/index.html` |
| CI | GitHub Actions: lint · build · unit (text-summary) · e2e · cache npm |

## O que cobrimos

| Área | Arquivos / foco |
|------|-----------------|
| Health / ready | liveness `GET /health`; readiness com Ollama/índice/SQLite/Telegram mockados; e2e `/ready` (telegram `disabled`) |
| Metrics (passo 5/8) | `MetricsService` contadores/latência + `setTelegramStatus`; e2e `GET /metrics` após `RagService.answer` |
| Logs (passo 5) | `resolveLogLevels`; sanitize de token/env; `StructuredLogger` JSON + `chatId` (ALS) |
| Telegram (passos 1/8) | mensagens puras; service sem token (`disabled`); handlers com Bot mockado; boot/`onStart`; 401+retry; ETIMEDOUT/409 classificados; RAG + sessão |
| Knowledge (passo 2) | chunker, reader, store, ingestion com **Ollama mockado** |
| Ollama | `embed`, `chat`, `ping` com `fetch` mockado (ok / erro / vazio) |
| RAG (passo 3) | cosseno, retrieve top-k + limiar, prompt/fontes, `RagService.answer` (ok / fallback / unavailable / histórico / métricas) |
| RAG prompt (passo 7) | few-shot/instruções; `flattenMarkdownTables`; omitir `Fontes:` em abstenção; `RAG_SCORE_RATIO` no retrieve; temperatura no `chat` |
| Sessão (passo 4) | `SessionStore` em `:memory:` (+ `ping`); helpers de histórico; `SessionService` (janela/prune/clear/ping); e2e com `SQLITE_PATH=:memory:` |

## Passo 6 e a suite

O passo 6 ([`passo-06-whatsapp.md`](passo-06-whatsapp.md)) é **somente documentação** (desenho WhatsApp + README de portfólio + ajustes de Compose). **Não** há módulo `whatsapp/`, webhook nem novos specs — de propósito: o CI não deve depender de Meta/Twilio/Baileys.

Quando um passo futuro implementar o adaptador, o padrão sugerido é o mesmo do Telegram: handlers com payloads fixture + core RAG/sessão mockado; Graph API fora do CI.

## Gaps fora de escopo (proxies no lab)

| Gap | Por quê | Proxy |
|-----|---------|-------|
| Ollama real no CI | Daemon + pull de modelo pesados | Mocks de `embed`/`chat`/`ping`/`fetch`; boot com warning; CI `KNOWLEDGE_INGEST_ON_BOOT=false` |
| Telegram Bot API real | Exige token e rede | Handlers + `createBot` mockados; classificador 401/409/ETIMEDOUT; e2e sem token (`disabled`) |
| Qualidade semântica do retrieve | Depende do modelo e da base | Asserts de ordenação/limiar/ratio com vetores sintéticos; smoke manual `scripts/verify-rag-prompt.mjs` |
| Latência / timeout reais de chat | Wall-clock variável | Timeout configurado no client; testes não dormem 60s |
| Chat real `llama3.2:1b` no CI | Pull ~1.3 GB + CPU | Mocks de `chat`/`fetch`; reprodução documentada no passo 7 |
| Arquivo SQLite em disco no CI | I/O e path frágeis | `:memory:` nos unitários/e2e; Compose usa volume real |
| Prometheus / OTel export | Fora do MVP Nest | Snapshot JSON in-memory + docs de evolução |
| Gate de % mínimo de coverage | Lab didático, não produto | Summary no CI; `test:cov` local opcional |
| WhatsApp Cloud API / Twilio | Fora do MVP (passo 6 = docs) | Desenho em `passo-06-whatsapp.md`; sem testes de canal |
| `docker compose up` no agente Cloud | Sem daemon Docker em alguns runners | Lint/build/test + revisão estática; Compose na máquina local |

## Como rodar

```bash
npm run lint
npm run build
npm test
npm run test:e2e
npm run test:cov
# abrir coverage/lcov-report/index.html
```

E2E desliga ingestão automática (`KNOWLEDGE_INGEST_ON_BOOT=false`) e usa sessão em memória (`SQLITE_PATH=:memory:`) para não depender de Ollama nem de arquivo local no smoke HTTP. O workflow CI exporta as mesmas envs + `LOG_LEVEL=error`.

## Princípio didático

Priorizar **funções puras** (chunker, cosseno, retrieve, prompt, histórico de sessão, sanitize/nível de log) e **orquestradores com dependências injetadas/mockadas**. Assim o lab ensina o fluxo RAG + sessão + observabilidade sem acoplar a suite a GPU, token ou rede.
