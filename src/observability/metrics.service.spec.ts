import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  let metrics: MetricsService;

  beforeEach(() => {
    metrics = new MetricsService();
  });

  it('acumula contadores por kind e latência', () => {
    metrics.recordRagAnswer('ok', 100);
    metrics.recordRagAnswer('fallback', 50);
    metrics.recordRagAnswer('unavailable', 200);

    const snap = metrics.snapshot();
    expect(snap.rag.questionsTotal).toBe(3);
    expect(snap.rag.answersOk).toBe(1);
    expect(snap.rag.answersFallback).toBe(1);
    expect(snap.rag.answersUnavailable).toBe(1);
    expect(snap.rag.latency.count).toBe(3);
    expect(snap.rag.latency.lastMs).toBe(200);
    expect(snap.rag.latency.maxMs).toBe(200);
    expect(snap.rag.latency.avgMs).toBeCloseTo(116.67, 1);
    expect(snap.telegram.status).toBe('disabled');
  });

  it('publica status do Telegram no snapshot', () => {
    metrics.setTelegramStatus({
      status: 'down',
      lastError: {
        at: '2026-12-08T00:00:00.000Z',
        code: 409,
        cause: 'conflito',
        tip: 'pare duplicados',
      },
    });
    expect(metrics.snapshot().telegram.status).toBe('down');
    expect(metrics.snapshot().telegram.lastError?.code).toBe(409);
  });

  it('reset zera o snapshot', () => {
    metrics.recordRagAnswer('ok', 10);
    metrics.setTelegramStatus({ status: 'up', username: 'x' });
    metrics.reset();
    const snap = metrics.snapshot();
    expect(snap.rag.questionsTotal).toBe(0);
    expect(snap.rag.latency.count).toBe(0);
    expect(snap.telegram.status).toBe('disabled');
  });
});
