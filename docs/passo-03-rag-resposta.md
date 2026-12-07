# Passo 3 — RAG + resposta com fonte / fallback

## Status

✅ Implementado — retrieve top-k (cosseno) → prompt restrito → Ollama chat → citação arquivo/seção; fallback quando o limiar não é atingido.

## Como o passo foi construído (evolução)

1. **Herdar o índice do passo 2** — `KnowledgeIngestionService.getIndex()` já entrega chunks com `embedding[]`. Sem reindexar a cada pergunta.
2. **Helpers puros primeiro** — similaridade, retrieve e prompt ficam em funções testáveis sem Nest (`rag.similarity`, `rag.retrieve`, `rag.prompt`). O `RagService` só orquestra.
3. **Completar o cliente Ollama** — `embed` já existia; `chat` passou de stub para `POST /api/generate` com o mesmo padrão de degradação (`null` + warning).
4. **Ligar o canal** — Telegram deixa de ecoar e chama `RagService.answer`; mensagem “consultando…” cobre a latência do LLM local.
5. **Documentar decisões** — limiar, top-k, prompt e modelo ficam explícitos aqui e no `.env.example` para estudo posterior.

Fluxo mental:

```text
Telegram texto
  → embed(pergunta) via nomic-embed-text
  → cosineSimilarity × chunks do índice JSON
  → filtra score ≥ RAG_MIN_SCORE, pega top RAG_TOP_K
  → se vazio: FALLBACK (“não sei”)
  → senão: prompt restrito + Ollama chat (OLLAMA_CHAT_MODEL)
  → anexa “Fontes: arquivo › seção”
```

## O que foi feito

1. **Retrieve por similaridade de cosseno**
   - `cosineSimilarity` em `src/rag/rag.similarity.ts`.
   - `retrieveTopK` em `src/rag/rag.retrieve.ts`: ignora embeddings vazios, aplica limiar e top-k.

2. **Prompt restrito + citação garantida**
   - `buildRagPrompt` injeta trechos com `fonte=` / `seção=` e manda o modelo usar **apenas** o contexto.
   - `formatAnswerWithSources` **anexa** as fontes no final (não confia só no LLM leve para citar).

3. **`OllamaService.chat`**
   - `POST /api/generate` com `stream: false`, modelo `OLLAMA_CHAT_MODEL` (`llama3.2:1b` padrão; `qwen2.5:1.5b` via env).
   - Timeout maior (60s); falha → `null` (mesmo espírito do embed).

4. **`RagService.answer`**
   - Orquestra: índice → embed pergunta → retrieve → fallback / chat → citação.
   - Kinds: `ok` | `fallback` | `unavailable` (índice/Ollama fora).

5. **Telegram**
   - Texto livre → RAG; `/start` atualizado; eco removido.
   - Sem token e sem Ollama a app **continua subindo** (health + warnings).

6. **Config**
   - `RAG_TOP_K` (padrão `3`), `RAG_MIN_SCORE` (padrão `0.35`) no `.env.example`.

7. **Testes**
   - Unitários com Ollama mockado (`embed`/`chat`/`fetch`); helpers puros; handlers Telegram com `RagService` mockado.
   - E2E de health segue com `KNOWLEDGE_INGEST_ON_BOOT=false`.

8. **Fora deste passo**
   - Histórico por `chatId` / `/reset` — passo 4.
   - Logs estruturados extras / doc de CI aprofundada — passo 5 (CI já existe desde o scaffold).

## Decisões tomadas (por quê)

| Decisão | Por quê |
| --- | --- |
| **Similaridade de cosseno** | Padrão para embeddings densos; escala-invariante; implementação ~15 linhas, didática. |
| **`RAG_MIN_SCORE=0.35`** | Limiar conservador para base pequena + modelo leve: abaixo disso a pergunta “não está na base”. Ajustável — embeddings `nomic` em FAQs curtas costumam marcar ~0.5+ no match bom; 0.35 evita falso negativo demais sem abrir para ruído. |
| **`RAG_TOP_K=3`** | Três seções cabem no contexto de `1b`/`1.5b` sem estourar prompt; a base Acme tem poucas seções. |
| **Citação anexada no código** | Modelos 1B esquecem ou inventam fontes; anexar `arquivo › seção` dos chunks recuperados torna a citação **determinística**. |
| **Prompt “só use o contexto”** | Reduz alucinação; o fallback explícito cobre o caso sem retrieve. |
| **`OLLAMA_CHAT_MODEL` configurável** | Lab deve rodar em máquina comum: `llama3.2:1b` (padrão) ou `qwen2.5:1.5b` sem mudar código. |
| **`/api/generate` (não `/api/chat`)** | Um único prompt string já montado; API mais simples para o lab; mesmo daemon Ollama. |
| **Kinds `fallback` vs `unavailable`** | “Não sei” (sem trecho relevante) ≠ “serviço fora” (sem embed/chat/índice) — UX e logs diferentes. |
| **Helpers puros + service orquestrador** | SRP / Clean Code: teste de cosseno sem Nest; service só coordena I/O. |
| **Boot sem Ollama/token** | Mesmo contrato dos passos 0–2: CI e smoke HTTP não dependem de segredo nem daemon. |
| **Mensagem “Consultando…”** | Chat local pode levar segundos; feedback imediato no Telegram. |

## Alternativas descartadas

| Alternativa | Por que não |
| --- | --- |
| Distância L2 / produto interno sem normalizar | Cosseno é o default pedagógico; L2 exigiria embeddings já normalizados de forma explícita. |
| Limiar fixo alto (ex. 0.7) sem env | Quebraria FAQs paraphrased com modelo leve; env permite calibrar na demo. |
| Confiar só no LLM para citar fonte | 1B alucina path/seção; citação programática é o diferencial do lab. |
| LangChain / LlamaIndex | Dependência pesada; obscurece o fluxo retrieve→prompt que o lab quer ensinar. |
| Sempre chamar o chat mesmo sem retrieve | Modelo inventaria resposta; contradiz o princípio “só com base nos docs”. |
| Falhar o boot sem chat model | Quebraria CI/health; o canal Telegram pode subir e avisar `unavailable`. |
| `/api/chat` com system/user roles | Útil em apps maiores; aqui o prompt único já carrega as regras. |
| Manter eco + RAG juntos | Eco confundiria o smoke do FAQ; passo 3 substitui o eco de propósito. |

## Trechos-chave explicados

### Cosseno (`rag.similarity.ts`)

```ts
return dot / (Math.sqrt(normA) * Math.sqrt(normB));
```

Mede o ângulo entre vetores: `1` = mesma direção, `0` = ortogonais. Dimensões diferentes ou norma zero → `0` (seguro para índice parcial do passo 2).

### Retrieve (`rag.retrieve.ts`)

```ts
const score = cosineSimilarity(queryEmbedding, chunk.embedding);
if (score >= minScore) scored.push({ chunk, score });
// ... sort desc + slice(0, topK)
```

Filtra antes de ordenar: limiar evita “melhor do pior” (o top-1 de uma pergunta irrelevante ainda seria lixo).

### Prompt + fontes (`rag.prompt.ts`)

```ts
'[Trecho N] fonte=produtos.md | seção=Linha Essencial'
// ...
formatAnswerWithSources(generated, sources)
// → texto\n\nFontes:\n- produtos.md › Linha Essencial
```

O modelo vê metadados no contexto; o usuário vê a lista **gerada pelo código** após a resposta.

### Orquestração (`rag.service.ts`)

```ts
embed(pergunta) → retrieveTopK → (vazio ? FALLBACK : chat(prompt) + fontes)
```

Três saídas estáveis para o Telegram: texto de sucesso, “não encontrei”, ou “Ollama/índice indisponível”.

### Chat Ollama (`ollama.service.ts`)

```ts
POST /api/generate { model, prompt, stream: false }
// ok → body.response.trim(); erro/timeout → null
```

Espelha `embed`: timeout + `null`, app não cai.

## Como inspecionar / testar (passo a passo)

### 1. Ambiente

```bash
cp .env.example .env
# opcional: TELEGRAM_BOT_TOKEN=...  (nunca commitar)
# opcional: OLLAMA_CHAT_MODEL=qwen2.5:1.5b
# opcional: calibrar RAG_MIN_SCORE / RAG_TOP_K
npm install
```

### 2. Ollama + modelos

```bash
docker compose up -d ollama
docker exec -it rag-telegram-faq-ollama ollama pull nomic-embed-text
docker exec -it rag-telegram-faq-ollama ollama pull llama3.2:1b
# ou: ollama pull qwen2.5:1.5b
```

### 3. Subir a app e ver ingestão

```bash
npm run start:dev
# log esperado: Ingestão knowledge: ... [ready]
curl -s http://localhost:3000/health
```

Sem Ollama: warning de ingestão/chat; `GET /health` segue `ok`.

### 4. Smoke no Telegram (com token)

1. `/start` → boas-vindas mencionando FAQ / citação.
2. Pergunta na base, ex.: `Quanto custa o plano básico?` → resposta + bloco `Fontes:`.
3. Pergunta fora, ex.: `Qual a capital da França?` → mensagem de fallback (“Não encontrei…”).
4. Com Ollama parado após boot sem índice: resposta `unavailable`.

### 5. Inspecionar retrieve localmente (sem Telegram)

Com índice gerado:

```bash
node -e "
const idx=require('./data/embeddings-index.json');
console.log(idx.chunks.map(c=>({id:c.id,heading:c.heading,dim:c.embedding.length})));
"
```

Ajuste fino do limiar: suba `RAG_MIN_SCORE` se respostas genéricas demais; baixe se fallback em perguntas válidas da base.

### 6. Suite automatizada

```bash
npm run lint
npm run build
npm test
npm run test:e2e
```

Ollama é **mockado** nos unitários (`fetch` / stubs de `embed`/`chat`) — CI verde sem daemon.

## Armadilhas encontradas

| Armadilha | Sintoma | Mitigação |
| --- | --- | --- |
| Índice sem embeddings (Ollama off no boot) | Toda pergunta vira `unavailable` | Subir Ollama, `pull nomic-embed-text`, reiniciar app para reingerir. |
| Modelo de chat não puxado | Embed ok, retrieve ok, resposta `unavailable` | `ollama pull llama3.2:1b` (ou o valor de `OLLAMA_CHAT_MODEL`). |
| Limiar alto demais | Fallback em perguntas válidas | Baixar `RAG_MIN_SCORE` (ex. `0.25`) e retestar. |
| Limiar baixo demais | Resposta “forçada” com fonte fraca | Subir limiar; conferir scores em log/teste. |
| LLM leve ignora “só use o contexto” | Alucinação ocasional | Prompt restrito + fallback pré-chat; citação anexada pelo código. |
| Timeout curto no chat | `null` em máquinas lentas | Timeout de chat 60s (embed continua 5s no boot). |
| Eco do passo 1 ainda na cabeça | Smoke antigo espera `eco:` | Passo 3 **substitui** o eco; atualize o roteiro mental / README. |
| Commit acidental de `.env` / índice | Segredo ou artefato local no git | `.gitignore` já ignora `.env` e `data/`; só `.env.example` versionado. |
| Checkout local atrasado do `main` | Código do passo 2 “sumiu” | `git fetch origin main && git pull` antes de ramificar. |

## O que ficou para o passo 4

Sessão curta por `chatId` em SQLite + `/reset` — implementado em [`passo-04-sessao-sqlite.md`](passo-04-sessao-sqlite.md).

## Referência

Voltar ao índice: [`evolucao-assistente.md`](evolucao-assistente.md) · cobertura: [`cobertura-testes.md`](cobertura-testes.md).
