// src/db.ts — встроенный node:sqlite (DatabaseSync), data/bot.db, схема из SRS/ARCHITECTURE
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || join(here, "..", "data");
mkdirSync(dataDir, { recursive: true });

export const DB_PATH = process.env.DB_PATH || join(dataDir, "bot.db");
export const db: DatabaseSync = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  tg_id INTEGER PRIMARY KEY,
  level_start TEXT,
  goal TEXT,
  state TEXT,
  micro_id TEXT,
  step TEXT,
  is_pro INTEGER DEFAULT 0,
  hw_count INTEGER DEFAULT 0,
  hw_date TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS progress (
  tg_id INTEGER,
  micro_id TEXT,
  completed_at TEXT,
  PRIMARY KEY (tg_id, micro_id)
);
CREATE TABLE IF NOT EXISTS srs_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id INTEGER,
  kind TEXT CHECK(kind IN ('word','grammar')),
  ref_id TEXT,
  due_at TEXT,
  interval_days REAL,
  streak INTEGER,
  last_result INTEGER,
  created_at TEXT,
  UNIQUE (tg_id, kind, ref_id)
);
CREATE TABLE IF NOT EXISTS answers_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id INTEGER,
  micro_id TEXT,
  kind TEXT,
  ref_id TEXT,
  correct INTEGER,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS homework_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id INTEGER,
  micro_id TEXT,
  payload_json TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS audio_cache (
  key TEXT PRIMARY KEY,
  file_id TEXT,
  created_at TEXT
);
`);

export const nowIso = () => new Date().toISOString();
export const todayIso = () => new Date().toISOString().slice(0, 10);
