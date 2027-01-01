// src/db.ts — встроенный node:sqlite (DatabaseSync), data/bot.db, схема v4 + миграции.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OLD_TO_NEW, V4_TO_V5, V5_RULE_REMAP } from "./migrate.js";
import { MICRO } from "./data/bot/curriculum.js";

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
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id INTEGER,
  name TEXT,
  ts TEXT
);
CREATE TABLE IF NOT EXISTS ai_cache (
  key TEXT PRIMARY KEY,
  prompt_hash TEXT,
  response TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS remedial_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tg_id INTEGER,
  rule_id TEXT,
  ts TEXT
);
`);

const USER_COLS: [string, string][] = [
  ["picks", "TEXT DEFAULT '{}'"],
  ["state_version", "INTEGER DEFAULT 0"],
  ["streak", "INTEGER DEFAULT 0"],
  ["last_active_date", "TEXT"],
  ["reminders", "INTEGER DEFAULT 1"],
  ["tz_offset", "INTEGER DEFAULT 3"],
  ["tones_weak", "INTEGER DEFAULT 0"],
  ["layout_shown", "INTEGER DEFAULT 0"],
  ["plan_date", "TEXT"],
  ["last_reminder_date", "TEXT"],
  ["plan_json", "TEXT"],
  ["profile_json", "TEXT"],
  ["placement_json", "TEXT"],
  ["assumed_ready", "INTEGER DEFAULT 1"],
];
const cols = (table: string): Set<string> =>
  new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((r) => r.name));
{
  const have = cols("users");
  for (const [name, def] of USER_COLS) if (!have.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${def}`);
  const srsCols = cols("srs_items");
  if (!srsCols.has("source")) db.exec("ALTER TABLE srs_items ADD COLUMN source TEXT DEFAULT 'lesson'");
}

const version = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
if (version < 4) {
  // Маппинг completed-прогресса старой разбивки (71 урок) на новую (49).
  const rows = db.prepare("SELECT tg_id, micro_id, completed_at FROM progress").all() as
    { tg_id: number; micro_id: string; completed_at: string }[];
  const ins = db.prepare("INSERT OR IGNORE INTO progress (tg_id, micro_id, completed_at) VALUES (?, ?, ?)");
  for (const r of rows) {
    const mapped = OLD_TO_NEW[r.micro_id];
    if (mapped) {
      db.prepare("DELETE FROM progress WHERE tg_id = ? AND micro_id = ?").run(r.tg_id, r.micro_id);
      for (const nid of mapped) ins.run(r.tg_id, nid, r.completed_at);
    }
  }
  // micro_id пользователя — по маппингу (state обработает bot.ts как legacy).
  const us = db.prepare("SELECT tg_id, micro_id FROM users WHERE micro_id IS NOT NULL").all() as { tg_id: number; micro_id: string }[];
  for (const u of us) {
    const mapped = OLD_TO_NEW[u.micro_id];
    if (mapped && mapped[0]) db.prepare("UPDATE users SET micro_id = ? WHERE tg_id = ?").run(mapped[0], u.tg_id);
  }
  db.exec("PRAGMA user_version = 4");
}

const version2 = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
if (version2 < 5) {
  // v4→v5: L15b → L15a (объединённый урок), правило g15a1 → g15b1
  const rows = db.prepare("SELECT tg_id, micro_id, completed_at FROM progress WHERE micro_id = 'L15b'").all() as
    { tg_id: number; micro_id: string; completed_at: string }[];
  const ins = db.prepare("INSERT OR IGNORE INTO progress (tg_id, micro_id, completed_at) VALUES (?, ?, ?)");
  for (const r of rows) {
    ins.run(r.tg_id, "L15a", r.completed_at);
    db.prepare("DELETE FROM progress WHERE tg_id = ? AND micro_id = 'L15b'").run(r.tg_id);
  }
  db.prepare("UPDATE users SET micro_id = 'L15a' WHERE micro_id = 'L15b'").run();
  for (const [oldRule, newRule] of Object.entries(V5_RULE_REMAP)) {
    db.prepare("UPDATE srs_items SET ref_id = ? WHERE ref_id = ? AND kind = 'grammar'").run(newRule, oldRule);
  }
  void V4_TO_V5;
  db.exec("PRAGMA user_version = 5");
}

const version3 = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
if (version3 < 6) {
  // v5→v6: plan_json → v7 канонический (единый маршрут, порядок MICRO; progress не трогаем).
  const rows = db.prepare("SELECT tg_id, plan_json FROM users WHERE plan_json IS NOT NULL").all() as
    { tg_id: number; plan_json: string }[];
  for (const r of rows) {
    try {
      const p = JSON.parse(r.plan_json) as Record<string, unknown>;
      if (p.version === 7) continue;
      const pac = (p.pacing && typeof p.pacing === "object" ? p.pacing : {}) as Record<string, unknown>;
      const next = {
        version: 7,
        order: MICRO.map((m) => m.id),
        skips: Array.isArray(p.skips) ? (p.skips as string[]).filter((x) => typeof x === "string") : [],
        pacing: {
          lessons_per_day: pac.lessons_per_day === 2 ? 2 : 1,
          review_density: pac.review_density === "high" ? "high" : "normal",
        },
        goal_pack: typeof p.goal_pack === "number" ? p.goal_pack : null,
        packs_shown: Array.isArray(p.packs_shown) ? (p.packs_shown as number[]).filter((x) => typeof x === "number") : [],
        rationale: typeof p.rationale === "string" ? p.rationale : "",
        source: "canonical",
      };
      db.prepare("UPDATE users SET plan_json = ? WHERE tg_id = ?").run(JSON.stringify(next), r.tg_id);
    } catch { /* битый план пересоберётся на лету (getPlan → null → канонический) */ }
  }
  db.exec("PRAGMA user_version = 6");
}

const version6 = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
if (version6 < 7) {
  // v6→v7: plan_json → v8 (51 урок, modes {full|fast}; порядок MICRO v8).
  const rows = db.prepare("SELECT tg_id, plan_json FROM users WHERE plan_json IS NOT NULL").all() as
    { tg_id: number; plan_json: string }[];
  for (const r of rows) {
    try {
      const p = JSON.parse(r.plan_json) as Record<string, unknown>;
      if (p.version === 8) continue;
      const pac = (p.pacing && typeof p.pacing === "object" ? p.pacing : {}) as Record<string, unknown>;
      const next = {
        version: 8,
        order: MICRO.map((m) => m.id),
        modes: Object.fromEntries(MICRO.map((m) => [m.id, "full"] as const)),
        skips: Array.isArray(p.skips) ? (p.skips as string[]).filter((x) => typeof x === "string") : [],
        pacing: {
          lessons_per_day: pac.lessons_per_day === 2 ? 2 : 1,
          review_density: pac.review_density === "high" ? "high" : "normal",
        },
        goal_pack: typeof p.goal_pack === "number" ? p.goal_pack : null,
        packs_shown: Array.isArray(p.packs_shown) ? (p.packs_shown as number[]).filter((x) => typeof x === "number") : [],
        rationale: typeof p.rationale === "string" ? p.rationale : "",
        source: "canonical",
      };
      db.prepare("UPDATE users SET plan_json = ? WHERE tg_id = ?").run(JSON.stringify(next), r.tg_id);
    } catch { /* битый план пересоберётся на лету (getPlan → null → канонический) */ }
  }
  db.exec("PRAGMA user_version = 7");
}

export const nowIso = () => new Date().toISOString();
export const todayIso = () => new Date().toISOString().slice(0, 10);

export function logEvent(tgId: number, name: string): void {
  try {
    db.prepare("INSERT INTO events (tg_id, name, ts) VALUES (?, ?, ?)").run(tgId, name, nowIso());
  } catch { /* события не должны ронять урок */ }
}
