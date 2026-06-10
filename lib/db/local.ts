import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const localDbPath = path.join(process.cwd(), "app_data", "0478_mvp_local.sqlite");

let localDb: Database.Database | null = null;

export function getLocalDb() {
  if (!localDb) {
    fs.mkdirSync(path.dirname(localDbPath), { recursive: true });
    localDb = new Database(localDbPath);
    localDb.pragma("journal_mode = WAL");
    localDb.pragma("foreign_keys = ON");
    ensureLocalSchema(localDb);
  }

  return localDb;
}

export function getLocalDbPath() {
  return localDbPath;
}

function ensureLocalSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS question_sets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      filters_json TEXT NOT NULL,
      question_count INTEGER NOT NULL,
      total_marks REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS question_set_items (
      question_set_id INTEGER NOT NULL REFERENCES question_sets(id) ON DELETE CASCADE,
      paper_id TEXT NOT NULL,
      question_ref TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      PRIMARY KEY (question_set_id, paper_id, question_ref)
    );

    CREATE TABLE IF NOT EXISTS export_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question_set_id INTEGER NOT NULL REFERENCES question_sets(id) ON DELETE CASCADE,
      format TEXT NOT NULL CHECK (format IN ('xlsx', 'md')),
      file_path TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS question_text_cache (
      paper_id TEXT NOT NULL,
      question_ref TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (paper_id, question_ref)
    );
  `);
}
