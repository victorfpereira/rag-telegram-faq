import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { SessionMessage, SessionRole } from './session.types';

interface MessageRow {
  role: string;
  content: string;
  created_at: string;
}

/**
 * Persistência SQLite do histórico por chatId (node:sqlite do Node 22).
 * Sem ORM — schema mínimo, didático e fácil de inspecionar com `sqlite3`.
 */
export class SessionStore {
  private constructor(private readonly db: DatabaseSync) {}

  static open(path: string): SessionStore {
    if (path !== ':memory:') {
      mkdirSync(dirname(path), { recursive: true });
    }

    const db = new DatabaseSync(path);
    const store = new SessionStore(db);
    store.migrate();
    return store;
  }

  close(): void {
    this.db.close();
  }

  append(chatId: string, role: SessionRole, content: string): void {
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO session_messages (chat_id, role, content, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(chatId, role, content, createdAt);
  }

  /**
   * Retorna as mensagens mais recentes (ordem cronológica crescente),
   * limitadas à janela configurada.
   */
  listRecent(chatId: string, limit: number): SessionMessage[] {
    if (limit <= 0) {
      return [];
    }

    const rows = this.db
      .prepare(
        `SELECT role, content, created_at
         FROM session_messages
         WHERE chat_id = ?
         ORDER BY id DESC
         LIMIT ?`,
      )
      .all(chatId, limit) as unknown as MessageRow[];

    return rows.reverse().map((row) => ({
      role: row.role as SessionRole,
      content: row.content,
      createdAt: row.created_at,
    }));
  }

  /** Remove o histórico do chat (comando /reset). */
  clear(chatId: string): void {
    this.db
      .prepare(`DELETE FROM session_messages WHERE chat_id = ?`)
      .run(chatId);
  }

  /** Apaga mensagens antigas além da janela (mantém o arquivo enxuto). */
  prune(chatId: string, keep: number): void {
    if (keep <= 0) {
      this.clear(chatId);
      return;
    }

    this.db
      .prepare(
        `DELETE FROM session_messages
         WHERE chat_id = ?
           AND id NOT IN (
             SELECT id FROM session_messages
             WHERE chat_id = ?
             ORDER BY id DESC
             LIMIT ?
           )`,
      )
      .run(chatId, chatId, keep);
  }

  count(chatId: string): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS total FROM session_messages WHERE chat_id = ?`,
      )
      .get(chatId) as unknown as { total: number } | undefined;
    return row?.total ?? 0;
  }

  /** Probe de readiness — confirma que o DB responde. */
  ping(): boolean {
    const row = this.db.prepare('SELECT 1 AS ok').get() as
      { ok: number } | undefined;
    return row?.ok === 1;
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS session_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chat_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_session_messages_chat_id
        ON session_messages (chat_id, id);
    `);
  }
}
