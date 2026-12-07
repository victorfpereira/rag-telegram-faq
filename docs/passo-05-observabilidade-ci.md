# Passo 5 — Observabilidade leve + CI

## Status

✅ Implementado — logs JSON com nível por env e correlação por `chatId`, `GET /ready` (Ollama + índice + SQLite), `GET /metrics` (contadores/latência RAG) e CI reforçada (lint · build · unit+coverage summary · e2e, cache npm, envs sem Ollama/token).

## Como o passo foi construído (evolução)

1. **Logger estruturado** — `StructuredLogger` no boot (`main.ts`) emite uma linha JSON por evento; `LOG_LEVEL` / `NODE_ENV` definem o corte.
2. **Correlação sem PII** — `AsyncLocalStorage` com `chatId` no Telegram; logs de pergunta/resposta **não** incluem o texto.
3. **Redação defensiva** — sanitizer remove padrão de token BotFather e valores de envs sensíveis se vazarem por engano.
4. **Readiness** — `GET /ready` agrega probes de Ollama (`/api/tags`), índice (chunks com embedding) e SQLite (`SELECT 1`); `GET /health` permanece liveness.
5. **Métricas in-memory** — `MetricsService` conta perguntas / kinds / latência; exposto em `GET /metrics` (JSON didático).
6. **CI** — workflow fixa `KNOWLEDGE_INGEST_ON_BOOT=false`, `SQLITE_PATH=:memory:`, `LOG_LEVEL=error`; remove `--passWithNoTests`; coverage summary nos unitários; cache npm do `setup-node`.
7. **Documentar** — este passo + índice + README + cobertura.

Fluxo mental:

```text
Telegram (chatId)
  → runWithCorrelation({ chatId })
  → RagService.answer → MetricsService.recordRagAnswer(kind, latencyMs)
  → logs JSON { ts, level, context, message, chatId }  // sem texto/token

HTTP GET /health  → liveness (processo)
HTTP GET /ready   → ollama + index + sqlite
HTTP GET /metrics → contadores RAG
```

## O que foi feito

1. **Logs estruturados**
   - `src/observability/structured-logger.ts` + `log-level.ts` + `log-sanitize.ts`.
   - `LOG_LEVEL=error|warn|log|debug|verbose` (alias `info` → `log`); production sem env → `warn+`.

2. **Correlação por `chatId`**
   - `correlation.context.ts` (`AsyncLocalStorage`).
   - Handlers `/reset` e texto livre embrulhados em `runWithCorrelation`.

3. **Health / readiness**
   - `GET /health` — `{ status: "ok" }` (inalterado na ideia de liveness).
   - `GET /ready` — `ready` | `degraded` + `checks.ollama|index|sqlite` (HTTP 200 sempre no lab; degradado ≠ crash).

4. **Métricas**
   - Contadores: `questionsTotal`, `answersOk|Fallback|Unavailable`.
   - Latência: `lastMs`, `avgMs`, `maxMs`, `count`.
   - Endpoint: `GET /metrics`.

5. **CI GitHub Actions**
   - Cache npm; Node 22; lint → build → unit (coverage text-summary) → e2e.
   - Envs de smoke sem Ollama/token no job.

6. **Testes**
   - Unitários de sanitize, log-level, logger, metrics, health readiness, ollama ping, session ping, RAG métricas.
   - E2E: `/health`, `/ready`, `/metrics`.

7. **Fora deste passo**
   - Prometheus/Grafana/OTel/Jaeger (como no kafka-lab passo 8) — YAGNI para Nest lab local.
   - WhatsApp — passo 6 futuro.

## Decisões tomadas (por quê)

| Decisão | Por quê |
| --- | --- |
| **JSON stdout em vez de pino/winston** | Zero dependência nova; didático; fácil de `jq`/`grep` no Compose. |
| **Correlação = `chatId` (ALS)** | No lab o “request id” natural do canal é o chat; evita inventar UUID HTTP para bot. |
| **Não logar texto da pergunta/resposta** | FAQ pode carregar PII; métricas/kind bastam para operar. |
| **`/ready` HTTP 200 mesmo degradado** | Lab ensina **reportar** estado; app deve subir sem Ollama (contraste com k8s estrito). |
| **Métricas JSON in-memory** | Paridade mental com “actuator simples”; Prometheus fica para evolução (como kafka-lab). |
| **`ObservabilityModule` `@Global`** | `MetricsService` injetável no RAG sem import circular espalhado. |
| **Probe Ollama em `/api/tags`** | Leve, sem gerar token; timeout 2s. |
| **CI com envs explícitas** | Garante smoke verde sem daemon Ollama nem `.env` commitado. |
| **Coverage summary no CI (não gate de %)** | Visibilidade sem travar o lab em % arbitrária. |

## Alternativas descartadas

| Alternativa | Por que não |
| --- | --- |
| pino / winston / nestjs-pino | Extra deps + config; JSON caseiro ensina o contrato. |
| OpenTelemetry + Jaeger agora | Perfeito no kafka-lab com Micrometer; aqui inflaria Compose e docs. |
| Prometheus text exposition | Útil em prod; JSON é suficiente e legível no `curl` didático. |
| `/ready` → 503 quando degradado | Quebraria a narrativa “sobe sem Ollama”; probes k8s ficam para fork. |
| Logar prompt/chunks em debug | Risco de vazar base/PII; `debug` fica para eventos, não conteúdo. |
| Métricas em SQLite | Overkill; processo local + restart zera — ok no lab. |

## Trechos-chave explicados

### Logger (`structured-logger.ts`)

```ts
const entry = { ts, level, context, message: sanitizeLogMessage(message), chatId? };
process.stdout.write(JSON.stringify(entry) + '\n');
```

Uma linha = um evento; `chatId` só aparece dentro de `runWithCorrelation`.

### Telegram + correlação

```ts
await runWithCorrelation({ chatId }, async () => {
  this.logger.log('rag_question_received'); // sem texto
  const answer = await this.rag.answer(trimmed, { history });
});
```

### RAG + métricas

```ts
const started = Date.now();
const answer = await this.answerInternal(...);
this.metrics.recordRagAnswer(answer.kind, Date.now() - started);
```

### Readiness (`health.service.ts`)

```ts
checks: { ollama: ping(/api/tags), index: chunksEmbedded>0, sqlite: SELECT 1 }
status: algum down/degraded → "degraded" : "ready"
```

## Como inspecionar / testar (passo a passo)

### 1. Ambiente

```bash
cp .env.example .env
# opcional: LOG_LEVEL=debug
# NÃO precisa de TELEGRAM_BOT_TOKEN nem Ollama para health/métricas
npm install
```

### 2. Subir e inspecionar logs JSON

```bash
npm run start:dev
# linha típica:
# {"ts":"...","level":"log","context":"Bootstrap","message":"HTTP listening on :3000 ..."}
```

Sem token: warning estruturado (sem vazar segredo). Sem Ollama: ingestão `failed`/`skipped` + `/ready` → `degraded`.

### 3. Endpoints

```bash
curl -s http://localhost:3000/health | jq .
curl -s http://localhost:3000/ready | jq .
curl -s http://localhost:3000/metrics | jq .
```

Com bot + Ollama: após algumas perguntas no Telegram, `/metrics` sobe `questionsTotal` / `answersOk` / latência.

### 4. Filtrar por chatId

```bash
# Compose / local: redirecione stdout e filtre
npm run start:dev 2>&1 | jq -c 'select(.chatId=="123456789")'
```

### 5. Suite + CI local

```bash
npm run lint
npm run build
npm test
npm run test:e2e
npm run test:cov
```

O workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) espelha isso com cache npm.

## Armadilhas encontradas

| Armadilha | Sintoma | Mitigação |
| --- | --- | --- |
| Logar `trimmed` “só em debug” | PII no stdout do Compose | Eventos sem payload; regra documentada. |
| Esquecer ALS no handler | Logs sem `chatId` | `runWithCorrelation` em texto e `/reset`. |
| Tratar `/ready` degradado como falha de boot | Panic operacional | Degraded é esperado sem Ollama; liveness é `/health`. |
| Commitar `.env` com token | Segredo no git | `.gitignore` + sanitize + doc; nunca commitamos `.env`. |
| `--passWithNoTests` eterno | CI “verde” sem suite | Removido — suite já existe desde passos anteriores. |
| Probe Ollama com embed/chat | Latência alta / side-effect | `/api/tags` + timeout 2s. |

## O que fica para o passo 6

WhatsApp como canal extra — desenho e decisões (Cloud API, webhook, adaptador, Twilio/Baileys): [`passo-06-whatsapp.md`](passo-06-whatsapp.md). Sem implementação de código no MVP.

## Referência

Voltar ao índice: [`evolucao-assistente.md`](evolucao-assistente.md) · cobertura: [`cobertura-testes.md`](cobertura-testes.md) · operação: [`README.md`](../README.md).
