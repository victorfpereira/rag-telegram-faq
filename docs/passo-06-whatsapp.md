# Passo 6 — WhatsApp como canal extra (desenho)

## Status

✅ Documentado — evolução de canal (WhatsApp Business Cloud API e alternativas). **Sem implementação de código** neste lab: o MVP continua Telegram-only; aqui ficam decisões, trade-offs e como a arquitetura atual isolaria o canal num adaptador.

## Como o passo foi construído (evolução)

1. **Fechar o MVP no Telegram** — passos 0–5 entregam ingestão, RAG com citação, sessão, observabilidade e CI. Canal estável = base para comparar custo/burocracia de outro messenger.
2. **Tratar WhatsApp como *adaptador*, não como reescrita** — `RagService`, `SessionService`, knowledge e métricas já são agnósticos de canal; só a borda (`TelegramService` + grammy) fala Bot API.
3. **Escolher a API “oficial” como referência** — WhatsApp Business Cloud API (Meta) é o caminho corporativo; Twilio e Baileys/Evolution entram como alternativas conscientes.
4. **Documentar webhook, custos e burocracia** — o que muda vs long polling do Telegram, sem fingir que “é só trocar o SDK”.
5. **Atualizar portfólio** — README com visão geral, Mermaid, quickstart Compose, demo e roadmap apontando para este passo.

Fluxo mental (alvo, não implementado):

```text
WhatsApp (Cloud API / Twilio / Evolution)
  → webhook HTTPS (GET verify + POST eventos)
  → WhatsAppAdapter (parse → sessionId + texto)
  → SessionService + RagService  // igual ao Telegram
  → reply via API do canal
```

## O que foi feito (neste passo)

1. **Doc didática** deste arquivo: Cloud API, webhook, custos/burocracia, adaptador, alternativas.
2. **README de portfólio** reorganizado (visão, arquitetura Mermaid, pré-requisitos, Compose + pull de modelos, tabela de ops, envs, demo, roadmap).
3. **Índice** [`evolucao-assistente.md`](evolucao-assistente.md) e [`cobertura-testes.md`](cobertura-testes.md) atualizados (passo 6 = docs; suite inalterada).
4. **Compose** revisado (healthchecks / depends_on) na medida do ambiente — ver armadilhas abaixo.
5. **Sem** módulo `whatsapp/`, sem tokens Meta/Twilio no `.env.example`, sem Evolution no `docker-compose.yml`.

## Decisões tomadas (por quê)

| Decisão | Por quê |
| --- | --- |
| **Só desenho, zero código de canal** | WhatsApp exige número comercial, app Meta, webhook público e compliance; poluiria o lab e o CI. |
| **Cloud API como referência principal** | Caminho oficial Meta → adequado a FAQ empresarial de portfólio; auditável. |
| **Adaptador de canal na borda** | Preserva `RagService` / sessão / knowledge; Telegram e WhatsApp viram *drivers*. |
| **`sessionId` = id estável do canal** | No Telegram é `chatId`; no WA seria `wa_id` / telefone normalizado — mesma janela SQLite. |
| **Webhook, não long polling** | Cloud API entrega eventos via HTTPS; precisa URL pública + verificação de assinatura. |
| **Twilio / Baileys como alternativas** | Mostra trade-offs (managed vs unofficial) sem endossar atalho frágil em produção. |
| **Não incluir Evolution API no Compose** | Útil em demos BR, mas arrasta stack Java/sessão WhatsApp e risco de ToS; fica roadmap. |

## WhatsApp Business Cloud API (referência)

### Peças

| Peça | Papel |
|------|--------|
| **Meta Business / App** | App no developers.facebook.com com produto WhatsApp. |
| **WABA** | WhatsApp Business Account vinculada ao app. |
| **Número** | Número de telefone aprovado (teste ou produção). |
| **Token** | Access token (temporário de dev ou System User em prod). |
| **Webhook** | URL HTTPS que recebe `messages` e status. |
| **Verify token** | Segredo seu na inscrição do webhook (challenge GET). |
| **App secret** | Assinatura `X-Hub-Signature-256` nos POSTs. |

### Webhook (contrato mental)

1. **GET** — Meta envia `hub.mode`, `hub.verify_token`, `hub.challenge`. Se o token bater, responda o challenge em texto puro.
2. **POST** — payload JSON com entradas `whatsapp_business_account` → `messages` (texto, mídia, etc.) e/ou `statuses`.
3. **Resposta rápida 200** — processar RAG de forma assíncrona se a latência do Ollama for alta; caso contrário a Meta reentrega.
4. **Enviar resposta** — `POST https://graph.facebook.com/vXX.X/{phone-number-id}/messages` com o texto do `RagService`.

Contraste com o lab atual: Telegram usa **long polling** (`grammy` `bot.start()`), sem URL pública. WhatsApp **obriga** borda HTTP exposta (túnel ngrok/cloudflared no dev; ingress no prod).

### Custos e burocracia (visão de portfólio)

| Tema | Telegram (MVP) | WhatsApp Cloud API |
|------|----------------|--------------------|
| Conta | `@BotFather` em minutos | Business Manager + verificação |
| Número | Não precisa | Número (ou teste Meta) |
| Hospedagem do bot | Polling OK atrás de NAT | Webhook HTTPS público |
| Mensagens livres | Chat aberto | Janela de 24h após msg do usuário; fora disso → **templates** pré-aprovados |
| Preço | Gratuito (Bot API) | Modelo de conversas / categorias (consulta Meta; muda com o tempo) |
| Compliance | Baixo atrito | Políticas de negócio, opt-in, categorias de template |
| Sandbox | Token basta | Números de teste / limites de conversa |

Para FAQ **reativo** (usuário pergunta → bot responde), a janela de 24h costuma bastar. Campanhas proativas exigem templates e outro desenho de produto — fora do escopo deste lab.

## Como a arquitetura atual isolaria o canal

Hoje a borda Telegram faz três coisas misturadas:

1. Transport (polling / reply).
2. Mapeamento `Context` → `chatId` + texto.
3. Orquestração: sessão → RAG → reply (+ correlação / métricas).

Desenho alvo (sem implementar):

```text
                    ┌─────────────────────────┐
  Telegram grammy ──┤ ChannelAdapter          │
  WhatsApp webhook──┤  inbound(text, sessionId)│──► Session + RAG + Metrics
  (futuro outros) ──┤  outbound(reply)         │
                    └─────────────────────────┘
```

| Responsabilidade | Fica no core | Fica no adaptador |
|------------------|--------------|-------------------|
| Chunk / embed / retrieve / prompt | ✅ | |
| Histórico SQLite por `sessionId` | ✅ | |
| Logs JSON + `/ready` + `/metrics` | ✅ | |
| Parse do update do messenger | | ✅ |
| Auth do canal (token Bot / assinatura Meta) | | ✅ |
| Formatação de reply (limites de tamanho, botões) | | ✅ |
| Comandos (`/start`, `/reset` vs menu WA) | | ✅ (UX do canal) |

O `TelegramService` atual já depende só de `RagService` + `SessionService` — é o embrião do adaptador. Extrair uma interface `ChannelInbound` / `FaqOrchestrator` seria o refator mecânico *se* um passo 7 implementasse WhatsApp.

Identidade de sessão sugerida: prefixar o id (`tg:<chatId>`, `wa:<wa_id>`) para não colidir se o mesmo SQLite servir dois canais.

## Alternativas e trade-offs

| Opção | Prós | Contras | Quando faz sentido |
|-------|------|---------|--------------------|
| **Meta Cloud API** (direto) | Oficial, sem proxy pago obrigatório, docs Meta | Burocracia, webhook, templates, ops própria | Produto sério / portfólio “enterprise-ready” |
| **Twilio (WhatsApp)** | DX familiar, números, painéis, SDKs | Custo Twilio + regras Meta; vendor lock | Time já no ecossistema Twilio; quer acelerar |
| **Baileys** (unofficial, Web multi-device) | Rápido para POC, sem WABA | Viola ToS Meta; sessão frágil; risco de ban; sem SLA | Experimento pessoal **não** vendável |
| **Evolution API** (wrap comum no BR) | REST pronto, Docker popular, vários engines | Camada a mais; ainda pode usar stack unofficial; ops/Java | Demo local rápida; avaliar ToS do engine escolhido |

**Recomendação didática deste lab:** documentar Cloud API (e Twilio como atalho managed). Baileys/Evolution aparecem para o leitor entender o atalho — **não** como caminho sugerido para o FAQ empresarial do README.

## Trechos-chave (contrato do adaptador — ilustrativo)

Não existe no repo; esboço para estudo:

```ts
// Ilustrativo — NÃO implementado neste passo
export interface ChannelMessage {
  sessionId: string; // ex.: "wa:5511999999999"
  text: string;
  channel: 'telegram' | 'whatsapp';
}

export interface ChannelAdapter {
  start(): Promise<void>;
  stop(): Promise<void>;
  send(sessionId: string, text: string): Promise<void>;
}

// Orquestração já existente, reutilizável:
// history = session.getConversationTurns(sessionId)
// answer = await rag.answer(text, { history })
// session.appendUser / appendAssistant
```

Webhook Nest (futuro): `GET/POST /webhooks/whatsapp` no módulo HTTP — separado do long polling do grammy.

## Como inspecionar / estudar (sem implementar)

### 1. Relacionar com o código atual

```bash
# Borda de canal hoje
sed -n '1,80p' src/telegram/telegram.service.ts
# Core reutilizável
ls src/rag src/session src/knowledge src/observability
```

### 2. Subir o MVP (Telegram) e imaginar a troca só na borda

```bash
cp .env.example .env
# TELEGRAM_BOT_TOKEN=...  (nunca commitar)
docker compose up -d --build
docker exec -it rag-telegram-faq-ollama ollama pull nomic-embed-text
docker exec -it rag-telegram-faq-ollama ollama pull llama3.2:1b
docker compose restart app
curl -s http://localhost:3000/ready | jq .
```

### 3. Checklist mental antes de um fork “passo 7”

- [ ] App Meta + WABA + número de teste
- [ ] URL HTTPS pública para webhook
- [ ] Verify token + validação de assinatura
- [ ] Mapa `wa_id` → `sessionId`
- [ ] Política de templates (se sair da janela 24h)
- [ ] Secrets fora do git (igual `TELEGRAM_BOT_TOKEN`)
- [ ] Testes do adaptador com payloads JSON fixture (sem chamar Graph API no CI)

## Armadilhas encontradas / previstas

| Armadilha | Sintoma | Mitigação |
| --- | --- | --- |
| Tratar WA como “Telegram com outro SDK” | Surpresa com templates / 24h / opt-in | Ler este doc antes de codar |
| Long polling para Cloud API | Não há equivalente útil | Webhook desde o dia 1 |
| Commitar token Meta / Twilio | Segredo no git | Só placeholders no `.env.example`; nunca `.env` |
| Baileys em demo de cliente | Ban / ToS | Deixar explícito no README: unofficial |
| Processar RAG síncrono no POST do webhook | Timeout / reentrega Meta | Ack rápido + fila/async (evolução) |
| Compose sobe app antes do Ollama / sem modelos | `/ready` degraded, embeddings vazios | Healthcheck Ollama + `ollama pull` + `restart app` (README) |
| Docker ausente no agente CI/dev efêmero | Não dá para `compose up` aqui | Validar lint/build/test + revisão estática do Compose; demo Compose na máquina local |

## Validação Docker Compose (neste ambiente)

- **Agente Cloud:** sem daemon Docker (`docker` / `docker.sock` indisponíveis) — não foi possível `docker compose up` aqui.
- **Revisão estática:** `Dockerfile` multi-stage Node 22, `knowledge/` copiado, volume `app_data` para índice + SQLite; Compose passa envs alinhadas ao `.env.example`.
- **Melhorias aplicadas neste passo:** healthcheck do Ollama + `depends_on` com condição; `mkdir` de `/app/data` na imagem; healthcheck HTTP da app via `fetch` do Node.
- **Validado sem Compose:** `npm run lint` · `build` · `test` · `test:e2e`; smoke local `GET /health` · `/ready` · `/metrics` (ready `degraded` sem Ollama — esperado).

## O que *não* fica neste repositório

- Credenciais WhatsApp / Twilio
- Container Evolution API
- Implementação de webhook ou templates
- Mudança do canal padrão (continua Telegram)

## Referência

Voltar ao índice: [`evolucao-assistente.md`](evolucao-assistente.md) · cobertura: [`cobertura-testes.md`](cobertura-testes.md) · operação: [`README.md`](../README.md).
