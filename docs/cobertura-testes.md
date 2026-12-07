# Cobertura de testes (rag-telegram-faq-lab)

## Stack

| Camada | Ferramenta |
|--------|------------|
| Unitários | **Jest** + `@nestjs/testing` (mocks de providers / `fetch`) |
| E2E HTTP | Jest + Supertest (`test/app.e2e-spec.ts`) |
| Cobertura | `npm run test:cov` → `coverage/lcov-report/index.html` |

## O que cobrimos

| Área | Arquivos / foco |
|------|-----------------|
| Health | controller/service + e2e `GET /health` |
| Telegram | mensagens puras; service sem token; handlers com Bot mockado; RAG + sessão (`/reset`, histórico) |
| Knowledge (passo 2) | chunker, reader, store, ingestion com **Ollama mockado** |
| Ollama | `embed` e `chat` com `fetch` mockado (ok / erro / vazio) |
| RAG (passo 3) | cosseno, retrieve top-k + limiar, prompt/fontes, `RagService.answer` (ok / fallback / unavailable / histórico) |
| Sessão (passo 4) | `SessionStore` em `:memory:`; helpers de histórico; `SessionService` (janela/prune/clear); e2e com `SQLITE_PATH=:memory:` |

## Gaps fora de escopo (proxies no lab)

| Gap | Por quê | Proxy |
|-----|---------|-------|
| Ollama real no CI | Daemon + pull de modelo pesados | Mocks de `embed`/`chat`/`fetch`; boot com warning |
| Telegram Bot API real | Exige token e rede | Handlers com `Bot`/`Context` mockados |
| Qualidade semântica do retrieve | Depende do modelo e da base | Asserts de ordenação/limiar com vetores sintéticos |
| Latência / timeout reais de chat | Wall-clock variável | Timeout configurado no client; testes não dormem 60s |
| Arquivo SQLite em disco no CI | I/O e path frágeis | `:memory:` nos unitários/e2e; Compose usa volume real |

## Como rodar

```bash
npm run lint
npm run build
npm test
npm run test:e2e
npm run test:cov
# abrir coverage/lcov-report/index.html
```

E2E desliga ingestão automática (`KNOWLEDGE_INGEST_ON_BOOT=false`) e usa sessão em memória (`SQLITE_PATH=:memory:`) para não depender de Ollama nem de arquivo local no smoke HTTP.

## Princípio didático

Priorizar **funções puras** (chunker, cosseno, retrieve, prompt, histórico de sessão) e **orquestradores com dependências injetadas/mockadas**. Assim o lab ensina o fluxo RAG + sessão sem acoplar a suite a GPU, token ou rede.
