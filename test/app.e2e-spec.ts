import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { HealthStatus, ReadinessStatus } from './../src/health/health.types';
import { MetricsSnapshot } from './../src/observability/metrics.types';
import { MetricsService } from './../src/observability/metrics.service';
import { RagService } from './../src/rag/rag.service';

describe('App HTTP (e2e)', () => {
  let app: INestApplication<App>;
  const previousIngestFlag = process.env.KNOWLEDGE_INGEST_ON_BOOT;
  const previousSqlitePath = process.env.SQLITE_PATH;

  beforeEach(async () => {
    // Evita chamar Ollama no smoke HTTP (passo 2 degrada com warning no boot real).
    process.env.KNOWLEDGE_INGEST_ON_BOOT = 'false';
    // Sessão em memória — e2e não precisa de arquivo SQLite em disco.
    process.env.SQLITE_PATH = ':memory:';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/health (GET) — liveness', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    const body = response.body as HealthStatus;

    expect(body.status).toBe('ok');
    expect(body.service).toBe('rag-telegram-faq');
    expect(body.timestamp).toBeDefined();
  });

  it('/ready (GET) — readiness com checks (degraded sem Ollama/índice; telegram disabled ok)', async () => {
    const response = await request(app.getHttpServer())
      .get('/ready')
      .expect(200);
    const body = response.body as ReadinessStatus;

    expect(['ready', 'degraded']).toContain(body.status);
    expect(body.checks.ollama).toBeDefined();
    expect(body.checks.index).toBeDefined();
    expect(body.checks.sqlite.status).toBe('up');
    expect(body.checks.sqlite.path).toBe(':memory:');
    expect(body.checks.telegram.status).toBe('disabled');
  });

  it('/metrics (GET) — snapshot após uma pergunta RAG + telegram', async () => {
    const rag = app.get(RagService);
    const metrics = app.get(MetricsService);

    // Sem índice no e2e → unavailable; ainda assim conta pergunta.
    await rag.answer('pergunta de smoke');

    const response = await request(app.getHttpServer())
      .get('/metrics')
      .expect(200);
    const body = response.body as MetricsSnapshot;

    expect(body.service).toBe('rag-telegram-faq');
    expect(body.rag.questionsTotal).toBeGreaterThanOrEqual(1);
    expect(body.rag.answersUnavailable).toBeGreaterThanOrEqual(1);
    expect(metrics.snapshot().rag.latency.count).toBeGreaterThanOrEqual(1);
    expect(body.telegram.status).toBe('disabled');
  });

  afterEach(async () => {
    await app.close();
    if (previousIngestFlag === undefined) {
      delete process.env.KNOWLEDGE_INGEST_ON_BOOT;
    } else {
      process.env.KNOWLEDGE_INGEST_ON_BOOT = previousIngestFlag;
    }
    if (previousSqlitePath === undefined) {
      delete process.env.SQLITE_PATH;
    } else {
      process.env.SQLITE_PATH = previousSqlitePath;
    }
  });
});
