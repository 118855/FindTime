import * as SQLite from 'expo-sqlite';

export const DB_NAME = 'findtime.db';

export async function openDatabase(): Promise<SQLite.SQLiteDatabase> {
  return SQLite.openDatabaseAsync(DB_NAME);
}

export async function initSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS coordinations (
      id           TEXT PRIMARY KEY,
      title        TEXT NOT NULL,
      duration_min INTEGER NOT NULL,
      timezone     TEXT NOT NULL,
      status       TEXT NOT NULL DEFAULT 'draft',
      created_at   TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS participants (
      id               TEXT PRIMARY KEY,
      coordination_id  TEXT NOT NULL REFERENCES coordinations(id) ON DELETE CASCADE,
      name             TEXT NOT NULL,
      status           TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS time_windows (
      id               TEXT PRIMARY KEY,
      participant_id   TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      start_utc        TEXT NOT NULL,
      end_utc          TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id               TEXT PRIMARY KEY,
      coordination_id  TEXT NOT NULL REFERENCES coordinations(id) ON DELETE CASCADE,
      role             TEXT NOT NULL,
      content          TEXT NOT NULL,
      created_at       TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meeting_options (
      id               TEXT PRIMARY KEY,
      coordination_id  TEXT NOT NULL REFERENCES coordinations(id) ON DELETE CASCADE,
      start_utc        TEXT NOT NULL,
      end_utc          TEXT NOT NULL,
      score            REAL NOT NULL,
      attendee_ids     TEXT NOT NULL,  -- JSON array string
      reasoning        TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS confirmed_option (
      coordination_id  TEXT PRIMARY KEY REFERENCES coordinations(id) ON DELETE CASCADE,
      option_id        TEXT NOT NULL
    );
  `);
}
