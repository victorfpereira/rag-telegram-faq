# Passo 7 — Ajuste de prompt RAG (modelo leve)

## Status

✅ Implementado — corrige o sintoma “Não sei.” + Fontes com o chunk certo já recuperado.

## Sintoma (reportado)

Pergunta no Telegram: **“Qual o preço do plano básico?”**

Resposta observada:

```text
Não sei.

Fontes:
- produtos.md › Linha Essencial
- politica.md › Cancelamento e reembolso (fictício)
- politica.md › Política de atendimento e privacidade — Acme Demo Ltda
```

Ou seja:

1. O **retrieve encontrou** o chunk certo (`produtos.md › Linha Essencial`, em 1º).
2. O **top-k=3** trouxe também 2 chunks de `politica.md` (ruído).
3. O **chat** (`llama3.2:1b`) respondeu só “Não sei.”
4. O código **sempre anexava Fontes**, gerando a contradição visual.

## Causa raiz

Não foi falha de embeddings “não achar o preço”. A causa é a combinação:

| Fator | Efeito |
| --- | --- |
| Prompt rígido (“Se a resposta não estiver nos trechos, diga que não sabe”) | Modelo 1B **prioriza a regra de abster** em vez de ler a tabela. |
| Tabela Markdown (`\| SKU \| Nome \| … \|`) no contexto | 1B lê mal pipes/colunas; o preço “some” para o modelo. |
| `RAG_TOP_K=3` + `RAG_MIN_SCORE=0.35` sem corte relativo | Scores ~0.68 / 0.63 / 0.61 passam todos; `politica.md` entra no prompt. |
| Temperatura default do Ollama (~0.8) | Mais variação; abstenção fica frequente. |
| `formatAnswerWithSources` incondicional | Mesmo com “Não sei.”, lista as 3 fontes. |

### Reprodução medida neste lab (Ollama no host)

Com `nomic-embed-text` + pergunta “Qual o preço do plano básico?”:

```text
0.6789  produtos.md › Linha Essencial          ← certo
0.6278  politica.md › Cancelamento…            ← ruído
0.6106  politica.md › Política de atendimento… ← ruído
```

Prompt antigo + `llama3.2:1b` → `"Não sei."` (reproduzido).

Prompt novo + tabela achatada + corte relativo `0.95` + `temperature=0.1` → `"O Plano Básico custa R$ 99/mês."` (estável em várias runs).

## O que foi feito

1. **Prompt robusto para modelo pequeno** (`src/rag/rag.prompt.ts`)
   - Instruções em português: *extraia dos trechos*; *não diga “não sei” se o dado estiver no contexto*.
   - Few-shot curto (plano plus → R$ 199).
   - Contexto numerado `### Trecho N (arquivo › seção)`.
   - **Não** depende da frase antiga “diga que não sabe” (o fallback de código já cobre retrieve vazio).

2. **Achatar tabelas Markdown** (`flattenMarkdownTables`)
   - `| Plano Básico | … | R$ 99/mês |` → `- Plano Básico (ACME-PLAN-BASIC): R$ 99/mês — …`
   - Só no prompt (a base `knowledge/*.md` permanece didática com tabela).

3. **Corte relativo ao melhor score** (`RAG_SCORE_RATIO`, padrão `0.95`)
   - Após min-score + top-k, mantém só `score ≥ best * ratio`.
   - No bug do preço, sobra só `Linha Essencial`.

4. **Temperatura baixa** (`OLLAMA_CHAT_TEMPERATURE=0.1` no `/api/generate`).

5. **Fontes honestas**
   - Se a resposta parecer abstenção (`Não sei`, `Não encontrei`…), **não** anexa `Fontes:`.

6. **Testes** com Ollama mockado + helpers puros; script manual opcional.

7. **Docs** — este passo + índice + README + cobertura.

## Decisões tomadas (por quê)

| Decisão | Por quê |
| --- | --- |
| Manter `knowledge/produtos.md` em tabela | O lab ensina Markdown real; o flatten é adaptador para o LLM, não muda a fonte. |
| `RAG_SCORE_RATIO=0.95` (não só baixar top-k para 1) | Seguimentos (“e o plus?”) ainda podem precisar de 2 trechos próximos; o corte remove só o que está longe do melhor. |
| Omitir fontes em abstenção | UX: “Não sei” + lista de fontes é pior que só “Não sei”; o retrieve continua logado. |
| Temperatura 0.1 (não 0 absoluta obrigatória) | FAQ factual; 0.1 foi estável na reprodução; env permite calibrar. |
| Few-shot de preço | Ensina o formato esperado ao 1B sem prompt gigante. |
| Fallback de “não sei” só no código (retrieve vazio) | Separar *sem contexto* (determinístico) de *com contexto* (modelo deve extrair). |

## Alternativas descartadas

| Alternativa | Por que não |
| --- | --- |
| Trocar o modelo padrão para 3B/7B | Lab deve rodar em máquina comum; o ponto é tornar 1B útil. |
| Reescrever `produtos.md` só em bullets | Funciona, mas esconde o problema de tabelas; flatten no prompt é mais didático. |
| Confiar só no prompt sem corte relativo | Com top-3 ruidoso o 1B ainda falhava com frequência. |
| Sempre citar só o top-1 | Perde casos legítimos com dois trechos próximos; ratio é mais fino. |
| Pós-processar resposta com regex de preço | Frágil e esconde o ensino do prompt; preferimos arrumar retrieve+prompt. |
| `/api/chat` com roles | Também funciona; mantivemos `/api/generate` + prompt único por consistência do lab. |

## Como inspecionar / reproduzir

### Smoke automatizado (sem Ollama)

```bash
npm test -- --testPathPatterns='rag\.(prompt|retrieve|service)|ollama.service'
```

### Verificação manual com Ollama no host

```bash
# Ollama instalado + modelos:
ollama pull nomic-embed-text
ollama pull llama3.2:1b

node scripts/verify-rag-prompt.mjs
```

O script imprime scores do retrieve, chunks após `RAG_SCORE_RATIO` e a resposta do chat.

### Via app / Compose

```bash
docker compose up -d --build
docker exec -it rag-telegram-faq-ollama ollama pull nomic-embed-text
docker exec -it rag-telegram-faq-ollama ollama pull llama3.2:1b
docker compose restart app
# No Telegram: "Qual o preço do plano básico?"
# Esperado: preço R$ 99/mês + Fontes só de produtos.md (Linha Essencial)
```

### Envs novas

| Variável | Padrão | Papel |
| --- | --- | --- |
| `RAG_SCORE_RATIO` | `0.95` | Corte relativo ao melhor score (`1` desliga) |
| `OLLAMA_CHAT_TEMPERATURE` | `0.1` | Temperatura do `/api/generate` |

## Trechos-chave

```ts
// retrieve: minScore → topK → score ≥ best * ratio
applyScoreRatio(top, scoreRatio);

// prompt: tabela → linha factual
flattenMarkdownTables(content);

// resposta: não contradizer abstenção com fontes
if (looksLikeAbstention(answer)) return answer;
```

## Referência

Voltar ao índice: [`evolucao-assistente.md`](evolucao-assistente.md).
