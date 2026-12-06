import * as SQLite from 'expo-sqlite';
import { Appointment, DoctorSlot, SyncQueueItem } from '@/types/appointments';

const db = SQLite.openDatabaseSync('medicare_cloud.db');

export function initOfflineTables(): void {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS appointments_cache (
      appointment_id TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS slots_cache (
      slot_id TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sync_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_type TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      method TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      error_msg TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

export function cacheAppointments(items: Appointment[]): void {
  initOfflineTables();
  const now = new Date().toISOString();
  db.runSync(`DELETE FROM appointments_cache;`);
  for (const item of items) {
    db.runSync(
      `INSERT OR REPLACE INTO appointments_cache (appointment_id, json, updated_at) VALUES (?, ?, ?);`,
      [item.appointmentId, JSON.stringify(item), now]
    );
  }
}

export function upsertCachedAppointment(item: Appointment): void {
  initOfflineTables();
  db.runSync(
    `INSERT OR REPLACE INTO appointments_cache (appointment_id, json, updated_at) VALUES (?, ?, ?);`,
    [item.appointmentId, JSON.stringify(item), new Date().toISOString()]
  );
}

export function getCachedAppointments(): Appointment[] {
  initOfflineTables();
  const rows = db.getAllSync<{ json: string }>(
    `SELECT json FROM appointments_cache ORDER BY updated_at DESC;`
  );
  return rows
    .map((r) => {
      try {
        return JSON.parse(r.json) as Appointment;
      } catch {
        return null;
      }
    })
    .filter((item): item is Appointment => Boolean(item));
}

export function cacheSlots(items: DoctorSlot[]): void {
  initOfflineTables();
  const now = new Date().toISOString();
  db.runSync(`DELETE FROM slots_cache;`);
  for (const slot of items) {
    db.runSync(
      `INSERT OR REPLACE INTO slots_cache (slot_id, json, updated_at) VALUES (?, ?, ?);`,
      [slot.slotId, JSON.stringify(slot), now]
    );
  }
}

export function getCachedSlots(): DoctorSlot[] {
  initOfflineTables();
  const rows = db.getAllSync<{ json: string }>(`SELECT json FROM slots_cache;`);
  return rows
    .map((r) => {
      try {
        return JSON.parse(r.json) as DoctorSlot;
      } catch {
        return null;
      }
    })
    .filter((item): item is DoctorSlot => Boolean(item));
}

export function enqueueSyncMutation(params: {
  actionType: string;
  endpoint: string;
  method: 'POST' | 'PATCH';
  payload: Record<string, unknown>;
}): void {
  initOfflineTables();
  db.runSync(
    `INSERT INTO sync_queue (action_type, endpoint, method, payload_json, status, created_at) VALUES (?, ?, ?, ?, 'PENDING', ?);`,
    [
      params.actionType,
      params.endpoint,
      params.method,
      JSON.stringify(params.payload),
      new Date().toISOString()
    ]
  );
}

export function listPendingSyncQueue(): SyncQueueItem[] {
  initOfflineTables();
  return db.getAllSync<SyncQueueItem>(
    `SELECT id, action_type, endpoint, method, payload_json, status, error_msg, created_at FROM sync_queue ORDER BY id ASC;`
  );
}

export function removeSyncQueueItem(id: number): void {
  initOfflineTables();
  db.runSync(`DELETE FROM sync_queue WHERE id = ?;`, [id]);
}

export function markSyncQueueFailed(id: number, errorMsg: string): void {
  initOfflineTables();
  db.runSync(`UPDATE sync_queue SET status = 'FAILED', error_msg = ? WHERE id = ?;`, [
    errorMsg,
    id
  ]);
}
