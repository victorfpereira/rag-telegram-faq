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
| Health / ready | liveness `GET /health`; readiness com Ollama/índice/SQLite mockados; e2e `/ready` |
| Metrics (passo 5) | `MetricsService` contadores/latência; e2e `GET /metrics` após `RagService.answer` |
| Logs (passo 5) | `resolveLogLevels`; sanitize de token/env; `StructuredLogger` JSON + `chatId` (ALS) |
| Telegram | mensagens puras; service sem token; handlers com Bot mockado; RAG + sessão (`/reset`, histórico) |
| Knowledge (passo 2) | chunker, reader, store, ingestion com **Ollama mockado** |
| Ollama | `embed`, `chat`, `ping` com `fetch` mockado (ok / erro / vazio) |
| RAG (passo 3) | cosseno, retrieve top-k + limiar, prompt/fontes, `RagService.answer` (ok / fallback / unavailable / histórico / métricas) |
| Sessão (passo 4) | `SessionStore` em `:memory:` (+ `ping`); helpers de histórico; `SessionService` (janela/prune/clear/ping); e2e com `SQLITE_PATH=:memory:` |

## Gaps fora de escopo (proxies no lab)

| Gap | Por quê | Proxy |
|-----|---------|-------|
| Ollama real no CI | Daemon + pull de modelo pesados | Mocks de `embed`/`chat`/`ping`/`fetch`; boot com warning; CI `KNOWLEDGE_INGEST_ON_BOOT=false` |
| Telegram Bot API real | Exige token e rede | Handlers com `Bot`/`Context` mockados |
| Qualidade semântica do retrieve | Depende do modelo e da base | Asserts de ordenação/limiar com vetores sintéticos |
| Latência / timeout reais de chat | Wall-clock variável | Timeout configurado no client; testes não dormem 60s |
| Arquivo SQLite em disco no CI | I/O e path frágeis | `:memory:` nos unitários/e2e; Compose usa volume real |
| Prometheus / OTel export | Fora do MVP Nest | Snapshot JSON in-memory + docs de evolução |
| Gate de % mínimo de coverage | Lab didático, não produto | Summary no CI; `test:cov` local opcional |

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
