# Passo 8 — Diagnóstico do canal Telegram

## Status

✅ Implementado — logs de boot/falha com causa + tip, estado `telegram` em `/ready` e `/metrics`, retentativa com backoff sem derrubar a app, testes com grammy mockado.

## Sintoma (reportado)

No lab real (Docker/WSL), o container **perdeu saída de rede** para `api.telegram.org` (`ETIMEDOUT`). O bot ficou **mudo**:

1. Não respondia no Telegram.
2. Nos logs quase não havia pista — só o warning experimental do SQLite (`node:sqlite`).
3. `GET /ready` continuava dizendo `ready` (Ollama + índice + SQLite ok), **sem** refletir que o long polling estava morto/silencioso.

Ou seja: a app Nest “saudável” na HTTP mas o canal Telegram invisível operacionalmente.

## Causa raiz

| Fator | Efeito |
| --- | --- |
| grammy retenta `getUpdates` em erro de rede **só com `debug` interno** | Timeout/DNS não aparece no stdout padrão (`LOG_LEVEL=log/warn`). |
| `bot.start()` rejeita em **401/409** | Sem catch + classificação, o operador não vê tip acionável. |
| `/ready` só olhava Ollama · índice · SQLite | Canal Telegram fora do readiness → falso “ready”. |
| Token ausente vs canal quebrado misturados mentalmente | Precisamos de `disabled` ≠ `down`. |

Não foi bug do RAG nem do SQLite — foi **falta de superfície de diagnóstico** no canal.

## O que foi feito

1. **Boot explícito** — em `onStart` (após `getMe` do grammy): log `telegram_bot_started` com `@username` e meta JSON (`event`, `username`, `mode`).
2. **Classificador de erros** (`telegram.diagnostics.ts`) — 401, 409, 429, `HttpError`/`ETIMEDOUT`/`ENOTFOUND`… → `cause` + `tip` + `fatalForPolling`, **sem token**.
3. **Interceptor na API grammy** — `bot.api.config.use(...)` observa `getMe`/`getUpdates`: sucesso → `up` + `lastPollOkAt`; falha → `down` + `lastError` + log `warn`/`error` (cooldown 30s para flood de rede).
4. **Retry com backoff** — se `bot.start()` cai (401/409/falha de boot), agenda reinício (2s → … → 60s). A app HTTP **não** cai.
5. **`GET /ready`** — `checks.telegram: { status: up\|down\|disabled, username?, lastPollOkAt?, lastError? }`.
   - `disabled` (sem token) **não** força `degraded` sozinho.
   - `down` (token presente, canal falhando) **degrada** o readiness global.
6. **`GET /metrics`** — espelho `telegram` (via `MetricsService.setTelegramStatus`, sem ciclo de módulo Observability↔Telegram).
7. **Testes** — diagnostics puros + `TelegramService` com `createBot` mockado (boot, 401+retry, ETIMEDOUT, 409) + health/metrics/e2e.
8. **Docs** — este passo + índice + README (Troubleshooting) + cobertura.

## Decisões tomadas (por quê)

| Decisão | Por quê |
| --- | --- |
| `disabled` ≠ `down` | Lab deve subir sem token (CI/Compose); “sem token” não é incidente de rede. |
| `down` degrada `/ready` | Evita o falso `ready` do sintoma real; HTTP 200 permanece (lab reporta, não panic k8s). |
| Transformer na API em vez de fork do grammy | Captura rede no polling **e** getMe sem patchar `node_modules`. |
| Cooldown 30s nos logs de rede | ETIMEDOUT a cada ~3s do grammy viraria flood; tip continua no `/ready`. |
| Backoff após 401/409 | 409 some se a outra instância morrer; 401 após corrigir `.env` recupera sem restart manual do Nest. |
| Tips com `wsl --shutdown` / DNS / BotFather | Espelham o troubleshooting real do usuário Windows/WSL + Docker. |
| Status em Metrics via setter | Evita import circular `ObservabilityModule` → `TelegramModule` → Rag → Metrics. |
| Sanitize já existente | Token no env/mensagem continua redigido; tips nunca incluem o segredo. |

## Alternativas descartadas

| Alternativa | Por que não |
| --- | --- |
| Dependência de health-check HTTP externo só para Telegram | Mais peça; o próprio polling já é o sinal. |
| Derrubar o processo Nest em ETIMEDOUT | Piora o lab: `/health` some junto; Compose reinicia em loop sem tip. |
| Tratar `disabled` como degraded | Quebra a narrativa “sobe sem token” (passos 0–5 / CI). |
| Logar cada retry interno do grammy sem cooldown | Ruído inútil no Compose. |
| Prometheus/alertas | Continua YAGNI; JSON em `/ready` + logs basta no lab. |
| Webhook só para “ter logs melhores” | Fora do escopo; long polling permanece o modo lab. |

## Como o passo foi construído (evolução)

```text
Sintoma: bot mudo + /ready ready + logs só SQLite
  → classificar erros grammy/rede (cause + tip)
  → observar getMe/getUpdates (transformer)
  → status up|down|disabled + lastPollOkAt/lastError
  → /ready e /metrics expõem telegram
  → retry backoff se start() morrer
  → testes mockando Bot + docs de troubleshooting
```

## Trechos-chave

```ts
// Transformer: sucesso em getUpdates/getMe → up
bot.api.config.use(async (prev, method, payload, signal) => {
  try {
    const result = await prev(method, payload, signal);
    if (method === 'getUpdates' || method === 'getMe') this.markPollOk();
    return result;
  } catch (err) {
    this.observeApiError(err, method); // status=down + log tip
    throw err; // grammy segue seu retry interno
  }
});
```

```ts
// Readiness: disabled não degrada; down sim
const degraded =
  ollama.status !== 'up' ||
  index.status !== 'up' ||
  sqlite.status !== 'up' ||
  telegram.status === 'down';
```

## Como inspecionar / reproduzir

### Smoke automatizado (sem token / sem rede Telegram)

```bash
npm run lint && npm run build && npm test && npm run test:e2e
# foque no canal:
npm test -- --testPathPatterns='telegram\.(diagnostics|service)|health\.(service|controller)|metrics.service'
```

Sem `TELEGRAM_BOT_TOKEN`:

```bash
curl -s http://localhost:3000/ready | jq .checks.telegram
# { "status": "disabled", "detail": "TELEGRAM_BOT_TOKEN ausente ..." }

curl -s http://localhost:3000/metrics | jq .telegram
```

### Guia de troubleshooting (comandos úteis)

#### 1. Logs da app

```bash
docker compose logs app --tail=100
# procure: telegram_bot_started | telegram_api_error | telegram_retry
docker compose logs app 2>&1 | jq -c 'select(.message|tostring|test("telegram"))'
```

Esperado no boot com token ok:

```text
telegram_bot_started Bot @seu_bot iniciado (long polling).
```

#### 2. getMe via Node (valida token + rede do **host**)

```bash
# NÃO cole o token em chats/issues. Use o .env local.
node -e "
require('dotenv/config');
const t=process.env.TELEGRAM_BOT_TOKEN;
if(!t){console.error('token vazio'); process.exit(1);}
fetch('https://api.telegram.org/bot'+t+'/getMe')
  .then(r=>r.json()).then(j=>{console.log(j.ok?j.result.username:j);})
  .catch(e=>console.error(e.code||e.message));
"
```

- `ok` + `username` → token e rede do host ok (problema pode ser só a rede do **container**).
- `401` → token errado/revogado (BotFather).
- `ETIMEDOUT` / `ENOTFOUND` → rede/DNS do ambiente onde o `node` rodou.

#### 3. DNS / rede no container

```bash
docker compose exec app getent hosts api.telegram.org
docker compose exec app node -e "fetch('https://api.telegram.org').then(r=>console.log(r.status)).catch(e=>console.error(e.cause?.code||e.message))"
```

#### 4. WSL / Docker Desktop sem saída

Sintoma clássico: host pinga, container dá `ETIMEDOUT`.

```bash
# No Windows (PowerShell/CMD), reinicia a VM WSL:
wsl --shutdown
# Depois suba de novo:
docker compose up -d --build
docker compose logs app --tail=50
```

#### 5. Erro 409 (outro getUpdates)

Duas instâncias com o **mesmo** token (Compose + `start:dev`, ou container antigo):

```bash
docker compose ps
# pare duplicados; só uma app com o token
docker compose up -d --scale app=1
```

Se “fantasma” ficar segurando o polling: `wsl --shutdown` ou revogar/gerar token no BotFather (atualize só o `.env`, **nunca** commit).

#### 6. Token vazio

```bash
# .env local (gitignored):
grep TELEGRAM_BOT_TOKEN .env
# TELEGRAM_BOT_TOKEN=   → disabled + warning claro no boot
```

`/ready` → `telegram.status=disabled` e **não** degrada sozinho se Ollama/índice/SQLite estiverem ok.

## Armadilhas

| Armadilha | Mitigação |
| --- | --- |
| Confiar só em `/health` | Liveness ≠ canal; use `/ready.checks.telegram`. |
| Commitar `.env` / token no getMe de exemplo | Docs usam `dotenv` + `.env` local; sanitize no logger. |
| Ignorar cooldown e achar que “parou de logar” | Olhe `lastError` em `/ready` mesmo sem linha nova. |
| Dois bots no mesmo token | 409 + tip; uma instância só. |

## O que fica depois

Evoluções possíveis (fora deste passo): webhook Telegram em produção, alertas externos, painel. O lab permanece incremental — canal WhatsApp continua só no desenho do passo 6.

## Referência

Índice: [`evolucao-assistente.md`](evolucao-assistente.md) · cobertura: [`cobertura-testes.md`](cobertura-testes.md) · operação: [`README.md`](../README.md).
