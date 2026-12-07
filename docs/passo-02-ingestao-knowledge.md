# Passo 2 — Ingestão da base knowledge

## O que foi feito

1. **Leitura de `knowledge/*.md`**
   - `readMarkdownDocuments` lista arquivos `.md` (não recursivo), ordenados.
   - Chunking por seções `##` (e preâmbulo/`#` inicial) em `chunkMarkdown` — função pura.

2. **Embeddings via Ollama**
   - `OllamaService.embed` chama `POST /api/embeddings` com `OLLAMA_EMBED_MODEL` (`nomic-embed-text`).
   - Timeout curto + retorno `null` se Ollama/modelo estiver ausente (**degradação graciosa**).
   - Fail-fast na ingestão: o primeiro embed nulo interrompe as demais tentativas HTTP.

3. **Índice local em JSON**
   - Persistido em `KNOWLEDGE_INDEX_PATH` (padrão `data/embeddings-index.json`).
   - `KnowledgeIngestionService` roda no boot (`OnModuleInit`), a menos que `KNOWLEDGE_INGEST_ON_BOOT=false`.
   - Módulo Nest `knowledge` + stub `RagService` já lê a contagem de chunks (retrieve no passo 3).

4. **Testes unitários**
   - Chunker, reader, store, ingestion (Ollama mockado) e `OllamaService.embed` (fetch mockado).
   - E2E de health desliga ingestão automática para não depender de Ollama.

5. **Fora deste passo**
   - Retrieve top-k, prompt, chat Ollama, citação de fonte — passo 3.
   - Sessão SQLite — passo 4.

## Decisões tomadas

| Decisão | Por quê |
| --- | --- |
| **Índice JSON em `data/`** | Base pequena do lab; zero binding nativo; pasta já ignorada no git. SQLite fica para sessão no passo 4 (**YAGNI**). |
| **Chunk por `##`** | Os `.md` de exemplo já são seccionados; chunks alinhados a “fonte/seção” do glossário. |
| **Boot sem Ollama** | CI e `npm run start:dev` sobem health/Telegram; warning deixa o gap óbvio (mesmo padrão do token). |
| **Fail-fast no embed** | Evita N timeouts no boot quando o daemon não está no ar. |
| **Helpers puros (`chunker`/`reader`/`store`)** | SRP: service só orquestra; testes sem Nest onde possível. |
| **`KNOWLEDGE_INGEST_ON_BOOT`** | Controle explícito para e2e/testes sem mock global de fetch. |

## Alternativas descartadas

| Alternativa | Por que não |
| --- | --- |
| SQLite + vetores já no passo 2 | Passo 0/4 reservam SQLite para sessão; JSON cobre o lab sem `better-sqlite3` no Alpine/CI. |
| Qdrant / Chroma / pgvector | Overkill para 3 arquivos Markdown de demo. |
| Falhar o boot sem embeddings | Quebraria o smoke do passo 0/1 e o CI. |
| Chunking por tokens fixos (ex. 512) | Menos legível para citar seção; os docs são curtos. |
| Biblioteca LangChain só para split | Dependência pesada; split por heading é suficiente. |

## Como inspecionar

```bash
cp .env.example .env
# opcional: TELEGRAM_BOT_TOKEN=...
npm install

# Suba o Ollama (Compose ou local) e puxe o modelo de embeddings:
docker compose up -d ollama
docker exec -it rag-telegram-faq-ollama ollama pull nomic-embed-text

npm run start:dev
# log esperado (com Ollama ok):
# Ingestão knowledge: 3 arquivo(s), N chunk(s), N com embedding → .../data/embeddings-index.json [ready]

# sem Ollama: warning + status failed/skipped; GET /health e bot (se token) seguem ok
curl -s http://localhost:3000/health

# inspecionar o índice
node -e "console.log(JSON.parse(require('fs').readFileSync('data/embeddings-index.json','utf8')).chunks.map(c=>({id:c.id,heading:c.heading,dim:c.embedding.length})))"
```

Testes:

```bash
npm run lint
npm run build
npm test
npm run test:e2e
```

## O que fica para o passo 3

Retrieve top-k + resposta com fonte / fallback: [`passo-03-rag-resposta.md`](passo-03-rag-resposta.md).
