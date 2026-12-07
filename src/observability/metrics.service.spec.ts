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
  });

  it('reset zera o snapshot', () => {
    metrics.recordRagAnswer('ok', 10);
    metrics.reset();
    const snap = metrics.snapshot();
    expect(snap.rag.questionsTotal).toBe(0);
    expect(snap.rag.latency.count).toBe(0);
  });
});
