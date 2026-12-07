# Passo 0 — Scaffold NestJS + docs

## O que foi feito

1. **Repositório NestJS + TypeScript**
   - App Nest mínimo com `GET /health` (`status`, `service`, `timestamp`).
   - Módulos stub preparados para evolução: `telegram`, `rag`, `ollama`, `session`.
   - Testes unitário (health) e e2e (`/health`).

2. **Documentação no padrão dos labs**
   - `README.md` com stack, como subir, smoke e tabela de passos.
   - `docs/evolucao-assistente.md` (índice + glossário + linha do tempo).
   - Este `passo-00` e placeholders dos passos 01–05.

3. **Base de conhecimento de exemplo**
   - `knowledge/horarios.md`, `knowledge/produtos.md`, `knowledge/politica.md` (Acme Demo Ltda, fictícia).

4. **Docker Compose**
   - Serviços `app` (Dockerfile multi-stage Node 22) + `ollama`.
   - `.env.example` com `TELEGRAM_BOT_TOKEN`, `OLLAMA_BASE_URL`, modelos e paths futuros.

5. **CI opcional (smoke)**
   - `.github/workflows/ci.yml`: lint, build, unit e e2e.

6. **Fora deste passo**
   - Bot Telegram real, embeddings, RAG e sessão — passos 1+.

## Decisões tomadas

| Decisão | Por quê |
| --- | --- |
| **NestJS** | Estrutura modular parecida com Spring; bom para portfólio e aprendizado. |
| **Telegram no MVP** | WhatsApp oficial é caro/burocrático; Telegram demo em minutos. |
| **Docs passo a passo** | Mesmo padrão de kafka-lab / rabbitmq-lab para estudo posterior. |
| **Ollama no Compose já no passo 0** | Serviço sobe cedo; chat/embeddings só entram quando o código precisar (**YAGNI** no cliente). |
| **SQLite depois** | Zero ops para sessão/índice, mas só no passo 4 — sem DB no scaffold. |
| **Módulos stub exportando services** | Deixa o grafo de dependências pronto sem implementar lógica (**ISP**/fronteiras claras). |
| **Health JSON simples** | Smoke imediato sem Actuator/Spring-like overkill. |

## Alternativas descartadas

| Alternativa | Por que não |
| --- | --- |
| Spring Boot neste lab | Últimos labs já são Java; aqui o foco é Node + LLM. |
| WhatsApp no passo 0 | Fora do MVP; documentar como evolução. |
| Python no core | Node é o caminho de aprendizado escolhido; Python só se surgir script pontual. |
| Vector DB pesado (Qdrant etc.) no dia 1 | YAGNI; começar simples e evoluir se o índice ficar insuficiente. |
| Implementar grammy/RAG já | Escopo explícito dos passos 1–3; scaffold deve rodar sem token nem GPU. |

## Como inspecionar

```bash
cp .env.example .env
npm install
npm run start:dev
# outro terminal:
curl -s http://localhost:3000/health
# {"status":"ok","service":"rag-telegram-faq","timestamp":"..."}

# opcional — Compose (app + Ollama; chat ainda não usado):
docker compose up -d --build
curl -s http://localhost:3000/health
```

## O que fica para o passo 1

Bot Telegram com `/start` e eco de mensagem — ver [`passo-01-telegram-basico.md`](passo-01-telegram-basico.md).
