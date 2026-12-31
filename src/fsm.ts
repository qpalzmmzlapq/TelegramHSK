// src/fsm.ts — состояния, порядок уроков, пользователи, прогресс, лимит ДЗ
import { db, nowIso, todayIso } from "./db.js";
import { MICRO, WORD_INDEX, GRAMMAR_INDEX } from "./data/bot/curriculum.js";

export type State =
  | "ONBOARD_LEVEL" | "ONBOARD_GOAL" | "PLACEMENT" | "ZERO_MODULE"
  | "HOOK" | "WORDS" | "PATTERN" | "DIALOGUE" | "SELF" | "SUMMARY"
  | "SRS_FREE" | "PROGRESS";

export const LESSON_STATES: State[] = ["HOOK", "WORDS", "PATTERN", "DIALOGUE", "SELF", "SUMMARY"];

// Старые состояния (до перехода на HOOK→…→SUMMARY) — при /today безопасно сбрасываем на начало урока.
export const LEGACY_LESSON_STATES = new Set(["WARMUP", "THEORY", "LISTENING", "PRACTICE", "HOMEWORK"]);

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
}

// База [1,2,3,4] у всех, затем порядок родителей по цели (5–15).
export const GOAL_ORDER: Record<string, number[]> = {
  travel: [7, 8, 9, 10, 12, 13, 14, 15, 6, 5, 11],
  work: [6, 7, 8, 9, 11, 5, 10, 12, 13, 14, 15],
  study: [5, 6, 9, 11, 7, 8, 10, 12, 13, 14, 15],
  self: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
};
export const GOAL_LABEL: Record<string, string> = {
  travel: "Туризм", work: "Работа", study: "Учёба", self: "Для себя",
};

export function lessonOrder(goal: string): string[] {
  const rest = GOAL_ORDER[goal] ?? GOAL_ORDER.self;
  const parents = [1, 2, 3, 4, ...rest];
  return parents.flatMap((p) => MICRO.filter((m) => m.parent === p).map((m) => m.id));
}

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
  const sets = keys.map((k) => `${k} = ?`).join(", ");
  const vals = keys.map((k) => patch[k] ?? null);
  db.prepare(`UPDATE users SET ${sets} WHERE tg_id = ?`).run(...vals, tgId);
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

/** Placement-зачёт: отметить базу L01a..L04b. */
export function markParentsCompleted(tgId: number, ids: string[]): void {
  for (const id of ids) markCompleted(tgId, id);
}

export function firstIncomplete(tgId: number, goal: string): string | undefined {
  return lessonOrder(goal).find((id) => !isCompleted(tgId, id));
}

export function startLesson(tgId: number, microId: string): void {
  setUser(tgId, { state: "HOOK", micro_id: microId, step: "h" });
}

// ---------- лимит ДЗ (DB-слой, основной) ----------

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
}

export const ALL_WORDS_TOTAL = MICRO.reduce((s, m) => s + m.words.length, 0);

export function progressStats(tgId: number): ProgressStats {
  const done = completedMicros(tgId);
  const micros = MICRO.filter((m) => done.includes(m.id));
  const words = micros.reduce((s, m) => s + m.words.length, 0);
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
  };
}
