import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

// Khabar keeps only its own small data here. Media, users and requests stay in
// Jellyfin and Jellyseerr. Append new migrations; never edit a shipped one.
const migrations: string[] = [
  `CREATE TABLE sessions (
     id TEXT PRIMARY KEY,
     jellyfin_user_id TEXT NOT NULL,
     user_name TEXT NOT NULL,
     is_admin INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     expires_at TEXT NOT NULL
   );
   CREATE INDEX sessions_expires_at ON sessions (expires_at);
   CREATE TABLE announcements (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     title TEXT NOT NULL,
     body TEXT NOT NULL,
     created_by TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     expires_at TEXT
   );
   CREATE TABLE settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   );`,
  // Nothing wrote to sessions before Jellyfin sign-in, so it is safe to replace.
  // Times are milliseconds since 1970. jellyfin_token is encrypted.
  `DROP TABLE sessions;
   CREATE TABLE sessions (
     id TEXT PRIMARY KEY,
     jellyfin_user_id TEXT NOT NULL,
     jellyfin_device_id TEXT NOT NULL,
     jellyfin_token TEXT NOT NULL,
     user_name TEXT NOT NULL,
     is_admin INTEGER NOT NULL,
     created_at INTEGER NOT NULL,
     checked_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL
   );
   CREATE INDEX sessions_expires_at ON sessions (expires_at);`,
];

export function openDatabase(dataDir: string): DatabaseSync {
  let path = ":memory:";
  if (dataDir !== ":memory:") {
    mkdirSync(dataDir, { recursive: true });
    path = join(dataDir, "khabar.sqlite");
  }
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  migrate(db);
  return db;
}

export function migrate(db: DatabaseSync): number {
  const row = db.prepare("PRAGMA user_version").get() as {
    user_version: number;
  };
  let version = row.user_version;
  while (version < migrations.length) {
    db.exec("BEGIN");
    try {
      db.exec(migrations[version]);
      version += 1;
      db.exec(`PRAGMA user_version = ${version}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  return version;
}
