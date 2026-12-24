const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function createDatabase(dbPath) {
  const target = dbPath || path.join(__dirname, '..', 'data', 'focusflow.db');
  if (target !== ':memory:') {
    fs.mkdirSync(path.dirname(target), { recursive: true });
  }

  const db = new DatabaseSync(target);
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      nickname TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      tag TEXT NOT NULL DEFAULT '工作',
      done INTEGER NOT NULL DEFAULT 0,
      pomodoros INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS focus_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      task_id TEXT,
      task_title TEXT NOT NULL,
      minutes INTEGER NOT NULL,
      mode TEXT NOT NULL,
      date_key TEXT NOT NULL,
      time_text TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_records_user_date ON focus_records(user_id, date_key);
  `);

  return db;
}

module.exports = { createDatabase };
