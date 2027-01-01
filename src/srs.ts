// src/srs.ts — математика интервалов, due-выборка, архив, assumed-засев
// Новая ошибка: due=now+24h, interval=1, streak=0.
// Верно: interval*=2 (1→2→4→8→16, потолок 16), streak+1, due=now+interval.
// Неверно: interval=1, streak=0, due=now+24h.
// Архив: interval>=16 && streak>=4 — не показывать в warmup.
import type { DatabaseSync } from "node:sqlite";
import { nowIso } from "./db.js";
import { microById } from "./data/bot/curriculum.js";

export const DAY_MS = 86_400_000;

export interface SrsItem {
  id: number;
  tg_id: number;
  kind: "word" | "grammar";
  ref_id: string;
  due_at: string;
  interval_days: number;
  streak: number;
  last_result: number;
  source?: string;
}

export function isArchived(it: { interval_days: number; streak: number }): boolean {
  return it.interval_days >= 16 && it.streak >= 4;
}

export function kindOf(refId: string): "word" | "grammar" {
  return refId.startsWith("g") ? "grammar" : "word";
}

/** Ошибка: создать или сбросить элемент. due=now+24h, interval=1, streak=0. */
export function addError(db: DatabaseSync, tgId: number, kind: "word" | "grammar", refId: string): void {
  const now = Date.now();
  db.prepare(`
    INSERT INTO srs_items (tg_id, kind, ref_id, due_at, interval_days, streak, last_result, created_at, source)
    VALUES (?, ?, ?, ?, 1, 0, 0, ?, 'lesson')
    ON CONFLICT(tg_id, kind, ref_id) DO UPDATE SET
      due_at = excluded.due_at, interval_days = 1, streak = 0, last_result = 0
  `).run(tgId, kind, refId, new Date(now + DAY_MS).toISOString(), nowIso());
}

/** Placement-засев: пропущенные уроки → слова и правила в SRS (assumed, due=+24ч). */
export function seedAssumed(db: DatabaseSync, tgId: number, microIds: string[]): void {
  const now = Date.now();
  const due = new Date(now + DAY_MS).toISOString();
  const ins = db.prepare(`
    INSERT INTO srs_items (tg_id, kind, ref_id, due_at, interval_days, streak, last_result, created_at, source)
    VALUES (?, ?, ?, ?, 1, 0, 0, ?, 'assumed')
    ON CONFLICT(tg_id, kind, ref_id) DO UPDATE SET
      due_at = excluded.due_at, interval_days = 1, streak = 0, source = 'assumed'
  `);
  for (const id of microIds) {
    const m = microById(id);
    if (!m) continue;
    for (const [zh] of m.words) ins.run(tgId, "word", "w" + zh, due, nowIso());
    for (const g of m.grammar) ins.run(tgId, "grammar", g.id, due, nowIso());
  }
}

/** Слово из бонус-пакета (goal_packs): srs_items source="bonus", due=+24ч. */
export function addBonus(db: DatabaseSync, tgId: number, zh: string): void {
  const ref = "w" + zh;
  db.prepare(`
    INSERT INTO srs_items (tg_id, kind, ref_id, due_at, interval_days, streak, last_result, created_at, source)
    VALUES (?, 'word', ?, ?, 1, 0, 0, ?, 'bonus')
    ON CONFLICT(tg_id, kind, ref_id) DO UPDATE SET
      due_at = excluded.due_at, interval_days = 1, streak = 0, source = 'bonus'
  `).run(tgId, ref, new Date(Date.now() + DAY_MS).toISOString(), nowIso());
}

/** Due-элементы (due_at<=now, без архива), по порядку созревания. limit=0 — все. */export function dueItems(db: DatabaseSync, tgId: number, limit = 3): SrsItem[] {
  const rows = db.prepare(`
    SELECT * FROM srs_items
    WHERE tg_id = ? AND due_at <= ?
      AND NOT (interval_days >= 16 AND streak >= 4)
    ORDER BY due_at ASC, id ASC
  `).all(tgId, nowIso()) as unknown as SrsItem[];
  return limit > 0 ? rows.slice(0, limit) : rows;
}

export function getItem(db: DatabaseSync, tgId: number, kind: "word" | "grammar", refId: string): SrsItem | undefined {
  return db.prepare(`SELECT * FROM srs_items WHERE tg_id = ? AND kind = ? AND ref_id = ?`)
    .get(tgId, kind, refId) as SrsItem | undefined;
}

/** Записать ответ: обновить элемент + строка в answers_log. Возвращает обновлённый элемент. */
export function answer(
  db: DatabaseSync, tgId: number,
  kind: "word" | "grammar", refId: string,
  correct: boolean, microId: string
): SrsItem {
  const now = Date.now();
  const it = getItem(db, tgId, kind, refId);
  let interval = 1;
  let streak = 0;
  if (correct) {
    interval = it ? Math.min(16, (it.interval_days || 1) * 2) : 1;
    streak = (it?.streak ?? 0) + 1;
  }
  const due = new Date(now + interval * DAY_MS).toISOString();
  if (it) {
    db.prepare(`UPDATE srs_items SET due_at=?, interval_days=?, streak=?, last_result=? WHERE id=?`)
      .run(due, interval, streak, correct ? 1 : 0, it.id);
  } else {
    db.prepare(`
      INSERT INTO srs_items (tg_id, kind, ref_id, due_at, interval_days, streak, last_result, created_at, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'lesson')
    `).run(tgId, kind, refId, due, interval, streak, correct ? 1 : 0, nowIso());
  }
  db.prepare(`INSERT INTO answers_log (tg_id, micro_id, kind, ref_id, correct, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(tgId, microId, kind, refId, correct ? 1 : 0, nowIso());
  return {
    id: it?.id ?? -1, tg_id: tgId, kind, ref_id: refId,
    due_at: due, interval_days: interval, streak, last_result: correct ? 1 : 0, source: it?.source,
  };
}

export interface SrsStats { total: number; archived: number; due: number; }
export function stats(db: DatabaseSync, tgId: number): SrsStats {
  const row = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN interval_days >= 16 AND streak >= 4 THEN 1 ELSE 0 END) AS archived
    FROM srs_items WHERE tg_id = ?
  `).get(tgId) as { total: number; archived: number | null };
  return { total: row.total, archived: row.archived ?? 0, due: dueItems(db, tgId, 0).length };
}

/** Ближайшее созревание (для «Следующее через ~Xч»). */
export function nextDue(db: DatabaseSync, tgId: number): Date | null {
  const row = db.prepare(`
    SELECT due_at FROM srs_items
    WHERE tg_id = ? AND NOT (interval_days >= 16 AND streak >= 4) AND due_at > ?
    ORDER BY due_at ASC LIMIT 1
  `).get(tgId, nowIso()) as { due_at: string } | undefined;
  return row ? new Date(row.due_at) : null;
}
