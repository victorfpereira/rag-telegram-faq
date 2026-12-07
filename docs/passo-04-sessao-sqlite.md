# Passo 4 — Sessão por usuário com SQLite

## Status

✅ Implementado — histórico curto por `chatId` em SQLite (`node:sqlite`), janela configurável, uso no RAG (seguimentos) e comando `/reset`. Índice de embeddings **permanece em JSON** (decisão documentada abaixo).

## Como o passo foi construído (evolução)

1. **Trocar o stub** — `SessionService` deixou de avisar “passo 4” e passou a abrir um arquivo SQLite no boot.
2. **Helpers puros primeiro** — reformulação de query e formatação de histórico ficam em `session.history.ts` (testáveis sem Nest/DB).
3. **Store fino** — `SessionStore` só fala SQL (`append` / `listRecent` / `clear` / `prune`); o service aplica a janela.
4. **Ligar Telegram + RAG** — texto livre lê o histórico, passa ao `RagService.answer`, persiste user+assistant; `/reset` limpa.
5. **Avaliar migração do índice JSON** — deliberadamente **não** migrar embeddings para o mesmo SQLite neste passo (ver decisão).
6. **Documentar** — volume Docker, envs, inspeção com `sqlite3`, armadilhas.

Fluxo mental:

```text
Telegram texto (chatId)
  → SessionService.getConversationTurns(chatId)
  → buildRetrievalQuery(pergunta, histórico)  // seguimento curto ganha contexto
  → embed → retrieve → prompt (+ bloco Histórico) → chat
  → append user + assistant (prune pela janela)
Telegram /reset → DELETE WHERE chat_id = ?
```

## O que foi feito

1. **SQLite via `node:sqlite` (Node 22)**
   - Tabela `session_messages (id, chat_id, role, content, created_at)`.
   - Path: `SQLITE_PATH` (padrão `./data/session.sqlite`; Compose: `data/session.sqlite` no volume `app_data`).

2. **Janela deslizante**
   - `SESSION_WINDOW_SIZE` (padrão `8` = tipicamente 4 turnos user/assistant).
   - Após cada append, `prune` mantém só as N mais recentes daquele `chatId`.

3. **Contexto no RAG**
   - `buildRetrievalQuery`: perguntas curtas/seguimento concatenam o último `user` antes do embed.
   - `buildRagPrompt`: bloco `### Histórico recente` para o LLM resolver “isso”, “e o preço?”.
   - Persistência fica no **Telegram** (orquestração de canal); `RagService` só recebe `history` (SRP).

4. **Comando `/reset`**
   - Limpa só o `chatId` atual; `/start` atualizado menciona o comando.

5. **Docker / boot**
   - Volume `app_data` já cobria `data/`; agora também guarda `session.sqlite`.
   - Sem token e sem Ollama a app **continua subindo** (health + warnings); SQLite abre mesmo assim.

6. **Testes**
   - Store em `:memory:`; history puro; service com janela; Telegram com session mockada; RAG com histórico no embed/prompt; e2e com `SQLITE_PATH=:memory:`.

7. **Fora deste passo**
   - Logs estruturados / CI aprofundada — passo 5 (workflow já existe desde o scaffold).

## Decisões tomadas (por quê)

| Decisão | Por quê |
| --- | --- |
| **`node:sqlite` (built-in Node 22)** | Zero binding nativo (`better-sqlite3` no Alpine exigiria toolchain); CI já usa Node 22; API sync simples e didática. Aceitamos o warning *Experimental* documentado. |
| **Manter embeddings em JSON** | Sessão = escrita frequente por chat; índice = bulk read-only gerado na ingestão. Misturar no mesmo DB acoplaria rebuild de vetores a mensagens, sem ganho no lab (base minúscula). Passo 2 já escolheu JSON por YAGNI; revisitar só se o índice crescer ou precisar de SQL/analytics. |
| **Reformulação determinística (sem LLM extra)** | Um `chat` só para reescrever a pergunta dobraria latência e falharia sem Ollama; heurística de seguimento + histórico no prompt cobre o caso didático. |
| **Janela por contagem de mensagens** | Simples de explicar e configurar; TTL/idle ficam para produto real. |
| **Prune no append** | Evita arquivo SQLite crescer sem bound em demos longas. |
| **Persistir no canal (Telegram), não no RagService** | Canal conhece `chatId`; RAG permanece reutilizável sem Telegram (SOLID / Clean Code). |
| **`SQLITE_PATH=:memory:` nos testes** | Suite sem I/O em disco; e2e não deixa artefato. |
| **Volume Compose em `/app/data`** | Um volume para índice JSON + sessão — operação única na demo. |

## Alternativas descartadas

| Alternativa | Por que não |
| --- | --- |
| Migrar índice de embeddings para SQLite agora | Sem dor atual; mistura workloads; passo 2/docs já apontam JSON; complexifica Alpine/inspeção sem benefício pedagógico imediato. |
| `better-sqlite3` / `sql.js` | Nativo = atrito no Docker Alpine; WASM = dep extra quando o runtime já traz SQLite. |
| Memória em `Map` sem disco | Perde histórico no restart — ruim para demo Compose. |
| Sempre mandar histórico inteiro ao embed | Polui o vetor da pergunta autônoma; heurística de seguimento é mais precisa. |
| Reescrita da pergunta via Ollama | Latência + dependência; contradiz “app sobe sem Ollama”. |
| ORM (TypeORM/Prisma) | Overkill para uma tabela; obscurece o SQL que o lab quer mostrar. |
| Sessão grammy/`session` middleware | Acoplaria storage ao framework do bot; Nest module fica reutilizável. |

## Trechos-chave explicados

### Store (`session.store.ts`)

```ts
SessionStore.open(path) // mkdir + DatabaseSync + CREATE TABLE IF NOT EXISTS
listRecent(chatId, limit) // ORDER BY id DESC LIMIT ? → reverse (cronológico)
prune(chatId, keep)       // DELETE … NOT IN (últimos keep)
```

Arquivo inspecionável com qualquer cliente SQLite; schema mínimo.

### Query de retrieve (`session.history.ts`)

```ts
if (looksLikeFollowUp(trimmed) && lastUser) {
  return `Contexto da conversa: ${lastUser.content}\n${trimmed}`;
}
```

“E o preço?” sozinho embedding-ruim; com a pergunta anterior do user, o cosseno encontra `produtos.md`.

### Prompt (`rag.prompt.ts`)

```ts
### Histórico recente
user: …
assistant: …
### Contexto
[Trecho 1] …
### Pergunta
…
```

Histórico **não** é fonte de verdade — a instrução manda usar só os trechos para fatos.

### Telegram (`telegram.service.ts`)

```ts
const history = this.session.getConversationTurns(chatId);
const answer = await this.rag.answer(trimmed, { history });
this.session.appendUser(chatId, trimmed);
this.session.appendAssistant(chatId, answer.text);
```

Ordem: responde com o histórico *anterior*; só então grava o turno atual.

## Como inspecionar / testar (passo a passo)

### 1. Ambiente

```bash
cp .env.example .env
# opcional: TELEGRAM_BOT_TOKEN=...
# opcional: SESSION_WINDOW_SIZE=6
npm install
```

### 2. Subir (local)

```bash
npm run start:dev
# log: Sessão SQLite pronta (./data/session.sqlite); janela=8 …
curl -s http://localhost:3000/health
ls -la data/session.sqlite
```

Sem token/Ollama: health ok; arquivo de sessão mesmo assim é criado no boot.

### 3. Docker Compose

```bash
docker compose up -d --build
docker volume ls | grep app_data
# SQLITE_PATH=data/session.sqlite dentro do container → volume app_data
```

### 4. Smoke no Telegram

1. `/start` → menciona histórico e `/reset`.
2. Pergunta: `Quanto custa o plano básico?` → resposta + fontes.
3. Seguimento: `E o do premium?` (ou `E o preço?`) → deve usar contexto da sessão.
4. `/reset` → confirma limpeza; próximo seguimento não “lembra” o anterior.

### 5. Inspecionar o SQLite

```bash
sqlite3 data/session.sqlite "SELECT id, chat_id, role, substr(content,1,60) FROM session_messages ORDER BY id;"
sqlite3 data/session.sqlite "SELECT chat_id, COUNT(*) FROM session_messages GROUP BY chat_id;"
```

Após `/reset` do seu chat, as linhas daquele `chat_id` somem.

### 6. Suite automatizada

```bash
npm run lint
npm run build
npm test
npm run test:e2e
```

## Armadilhas encontradas

| Armadilha | Sintoma | Mitigação |
| --- | --- | --- |
| Warning `ExperimentalWarning: SQLite` | Ruído no log Node 22 | Esperado com `node:sqlite`; documentado; API estável o bastante para o lab. |
| Pergunta de seguimento sem histórico | Retrieve fraco em “e isso?” | Garantir que append só ocorre após resposta; não limpar sessão sem `/reset`. |
| Janela grande demais | Prompt longo demais para modelo 1B | Baixar `SESSION_WINDOW_SIZE` (ex. 4–6). |
| Path SQLite sem diretório | Falha ao abrir arquivo | `SessionStore.open` faz `mkdirSync` do parent (exceto `:memory:`). |
| Commit de `data/*.sqlite` | Artefato local no git | `.gitignore` já ignora `data/` e `*.sqlite`. |
| E2E sem `:memory:` | Arquivo residual / path CI | `test/app.e2e-spec.ts` força `SQLITE_PATH=:memory:`. |
| Migrar embeddings “por simetria” | Escopo explode sem ganho | Decisão explícita: JSON fica; SQLite só sessão. |

## O que ficou para o passo 5

Observabilidade leve + CI — ✅ [`passo-05-observabilidade-ci.md`](passo-05-observabilidade-ci.md).

## Referência

Voltar ao índice: [`evolucao-assistente.md`](evolucao-assistente.md) · cobertura: [`cobertura-testes.md`](cobertura-testes.md).
