import Database from "better-sqlite3";
import path from "node:path";

const dbPath = path.join(
  process.cwd(),
  "outputs",
  "question_tagging_full",
  "final",
  "0478_question_tag_bank_v1_1.sqlite"
);

let db: Database.Database | null = null;

export function getDb() {
  if (!db) {
    db = new Database(dbPath, {
      fileMustExist: true,
      readonly: true,
    });
    db.pragma("query_only = ON");
  }

  return db;
}

export function getDbPath() {
  return dbPath;
}
