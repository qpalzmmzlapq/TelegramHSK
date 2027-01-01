// src/fsm.ts — состояния, пользователи, прогресс, streak, план дня
import { db, nowIso, todayIso } from "./db.js";
import { MICRO, WORD_INDEX, GRAMMAR_INDEX, allowedUpTo } from "./data/bot/curriculum.js";
import { lessonOrder, GOAL_LABEL } from "./order.js";
import type { LessonMode } from "./onboarding.js";

export type State =
  | "ONBOARD_FREE" | "ONBOARD_LEVEL" | "ONBOARD_GOAL" | "PLACEMENT" | "ZERO_MODULE" | "ZERO_SOFT"
  | "ADAPTIVE_TEST" | "REMEDIAL"
  | "WARMUP" | "TEXT" | "WORDS" | "NOTES" | "DRILL" | "SELF" | "SUMMARY"
  | "SRS_FREE" | "PROGRESS";

export const LESSON_STATES: State[] = ["WARMUP", "TEXT", "WORDS", "NOTES", "DRILL", "SELF", "SUMMARY"];
// Старые состояния (HOOK→… и ещё более ранние) — безопасно переводим на WARMUP текущего урока.
export const LEGACY_LESSON_STATES = new Set(["HOOK", "PATTERN", "DIALOGUE", "THEORY", "LISTENING", "PRACTICE", "HOMEWORK"]);

export interface UserRow {
  tg_id: number;
  level_start: string | null;
  goal: string | null;
  state: string | null;
  micro_id: string | null;
  step: string | null;
  is_pro: number;
  hw_count: number;
  hw_date: string | null;
  created_at: string;
  picks: string;
  state_version: number;
  streak: number;
  last_active_date: string | null;
  reminders: number;
  tz_offset: number;
  tones_weak: number;
  layout_shown: number;
  plan_date: string | null;
  last_reminder_date: string | null;
  plan_json: string | null;
  profile_json: string | null;
  placement_json: string | null;
  assumed_ready: number;
}

export { lessonOrder, GOAL_LABEL };

export function ensureUser(tgId: number): UserRow {
  const ex = getUser(tgId);
  if (ex) return ex;
  db.prepare(`
    INSERT INTO users (tg_id, state, is_pro, hw_count, created_at)
    VALUES (?, 'ONBOARD_LEVEL', 0, 0, ?)
  `).run(tgId, nowIso());
  return getUser(tgId)!;
}

export function getUser(tgId: number): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE tg_id = ?").get(tgId) as UserRow | undefined;
}

export function setUser(tgId: number, patch: Partial<Omit<UserRow, "tg_id" | "created_at">>): void {
  type PKey = Exclude<keyof UserRow, "tg_id" | "created_at">;
  const keys = Object.keys(patch) as PKey[];
  if (keys.length === 0) return;
  const sets = keys.map((k) => `${k} = ?`).join(", ");
  const vals = keys.map((k) => patch[k] ?? null);
  db.prepare(`UPDATE users SET ${sets} WHERE tg_id = ?`).run(...vals, tgId);
}

/** Переход состояния: обновляет поля и инкрементирует state_version (защита от устаревших кнопок). */
export function transition(tgId: number, patch: Partial<Omit<UserRow, "tg_id" | "created_at" | "state_version">>): UserRow {
  const u = getUser(tgId) ?? ensureUser(tgId);
  setUser(tgId, { ...patch, state_version: (u.state_version ?? 0) + 1 });
  return getUser(tgId)!;
}

// ---------- прогресс ----------

export function isCompleted(tgId: number, microId: string): boolean {
  return !!db.prepare("SELECT 1 FROM progress WHERE tg_id = ? AND micro_id = ?").get(tgId, microId);
}

export function completedMicros(tgId: number): string[] {
  return (db.prepare("SELECT micro_id FROM progress WHERE tg_id = ?").all(tgId) as { micro_id: string }[]).map((r) => r.micro_id);
}

export function markCompleted(tgId: number, microId: string): void {
  db.prepare("INSERT OR IGNORE INTO progress (tg_id, micro_id, completed_at) VALUES (?, ?, ?)")
    .run(tgId, microId, nowIso());
}

export function uncompleteMicro(tgId: number, microId: string): void {
  db.prepare("DELETE FROM progress WHERE tg_id = ? AND micro_id = ?").run(tgId, microId);
}

export function firstIncomplete(tgId: number, goal: string): string | undefined {
  const u = getUser(tgId);
  try {
    if (u?.plan_json) {
      const p = JSON.parse(u.plan_json) as { order?: string[]; plan?: { micro_id: string }[] };
      const ord = p.order ?? p.plan?.map((x) => x.micro_id) ?? [];
      const next = ord.find((id) => !isCompleted(tgId, id));
      if (next) return next;
    }
  } catch { /* fallback */ }
  return lessonOrder().find((id) => !isCompleted(tgId, id));
}

/**
 * Старт урока. full (по умолчанию): WARMUP → 7 шагов (~5 мин).
 * fast (flow v8): сразу TEXT/s2 — диалог+текст → detail → SI → DRILL → SELF
 * (~3 мин; без WARMUP-вопроса/WORDS/NOTES).
 */
export function startLesson(tgId: number, microId: string, mode: LessonMode = "full"): void {
  if (mode === "fast") transition(tgId, { state: "TEXT", micro_id: microId, step: "s2", picks: "{}" });
  else transition(tgId, { state: "WARMUP", micro_id: microId, step: "wu", picks: "{}" });
}

// ---------- streak и активность ----------

export function updateStreak(tgId: number): number {
  const u = ensureUser(tgId);
  const today = todayIso();
  if (u.last_active_date === today) return u.streak ?? 0;
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const streak = u.last_active_date === yesterday ? (u.streak ?? 0) + 1 : 1; // мягкий сброс без стыда
  setUser(tgId, { streak, last_active_date: today });
  return streak;
}

// ---------- лимит ДЗ (legacy DB-слой) ----------

export function hwCanCheck(u: UserRow): boolean {
  if (u.is_pro) return true;
  if (u.hw_date !== todayIso()) return true;
  return (u.hw_count ?? 0) < 3;
}
export function hwConsume(tgId: number): void {
  const u = getUser(tgId);
  if (!u) return;
  if (!u.is_pro) {
    const count = u.hw_date === todayIso() ? (u.hw_count ?? 0) + 1 : 1;
    setUser(tgId, { hw_count: count, hw_date: todayIso() });
  }
}

// ---------- статистика ----------

export interface ProgressStats {
  words: number;
  words_total: number;
  micros: number;
  micros_total: number;
  parents: number;
  parents_total: number;
  accuracy: number;
  topWeak: { ref_id: string; label: string }[];
  streak: number;
}

export const ALL_WORDS_TOTAL = new Set(MICRO.flatMap((m) => m.words.map((w) => w[0]))).size;

export function progressStats(tgId: number): ProgressStats {
  const u = ensureUser(tgId);
  const done = completedMicros(tgId);
  const micros = MICRO.filter((m) => done.includes(m.id));
  const words = new Set(micros.flatMap((m) => m.words.map((w) => w[0]))).size;
  const parentsDone = new Set(micros.map((m) => m.parent));
  const parentsAll = new Set(MICRO.map((m) => m.parent));
  const total = db.prepare("SELECT COUNT(*) AS n, SUM(correct) AS c FROM answers_log WHERE tg_id = ?").get(tgId) as { n: number; c: number | null };
  const weakRows = db.prepare(`
    SELECT ref_id, COUNT(*) AS n FROM answers_log
    WHERE tg_id = ? AND correct = 0
    GROUP BY ref_id ORDER BY n DESC, MAX(id) DESC LIMIT 3
  `).all(tgId) as { ref_id: string; n: number }[];
  const label = (refId: string) => {
    if (refId.startsWith("g")) { const g = GRAMMAR_INDEX[refId]; return g ? `${g.zh} (${g.ru})` : refId; }
    const w = WORD_INDEX[refId];
    return w ? `${w[0]} — ${w[2]}` : refId;
  };
  return {
    words,
    words_total: ALL_WORDS_TOTAL,
    micros: micros.length,
    micros_total: MICRO.length,
    parents: parentsDone.size,
    parents_total: parentsAll.size,
    accuracy: total.n ? Math.round((100 * (total.c ?? 0)) / total.n) : 0,
    topWeak: weakRows.map((r) => ({ ref_id: r.ref_id, label: label(r.ref_id) })),
    streak: u.streak ?? 0,
  };
}

export function microOfRef(refId: string): string | undefined {
  if (refId.startsWith("g")) return MICRO.find((m) => m.grammar.some((g) => g.id === refId))?.id;
  const zh = refId.startsWith("w") ? refId.slice(1) : refId;
  return MICRO.find((m) => m.words.some((w) => w[0] === zh))?.id;
}

export { allowedUpTo };
