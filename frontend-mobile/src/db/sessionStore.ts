import * as SQLite from 'expo-sqlite';
import { AuthSession } from '@/types/auth';

const db = SQLite.openDatabaseSync('medicare_cloud.db');

export function initSessionTable(): void {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS auth_session (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      session_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export function saveMobileSession(session: AuthSession): void {
  initSessionTable();
  db.runSync(
    `INSERT OR REPLACE INTO auth_session (id, session_json, updated_at) VALUES (1, ?, ?);`,
    [JSON.stringify(session), new Date().toISOString()]
  );
}

export function getMobileSession(): AuthSession | null {
  initSessionTable();
  const row = db.getFirstSync<{ session_json: string }>(
    `SELECT session_json FROM auth_session WHERE id = 1;`
  );
  if (!row?.session_json) return null;
  try {
    return JSON.parse(row.session_json) as AuthSession;
  } catch {
    return null;
  }
}

export function clearMobileSession(): void {
  initSessionTable();
  db.runSync(`DELETE FROM auth_session WHERE id = 1;`);
}
