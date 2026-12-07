import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { HealthStatus } from './../src/health/health.types';

describe('HealthController (e2e)', () => {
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

  it('/health (GET)', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    const body = response.body as HealthStatus;

    expect(body.status).toBe('ok');
    expect(body.service).toBe('rag-telegram-faq');
    expect(body.timestamp).toBeDefined();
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
