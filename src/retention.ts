// src/retention.ts — чистые правила удержания (напоминания, план дня) для бота и тестов.
export interface ReminderUser {
  reminders: number;
  level_start: string | null;
  goal: string | null;
  last_reminder_date: string | null;
  last_active_date: string | null;
  tz_offset: number;
}

export function localHour(tzOffset: number, now: Date = new Date()): number {
  return (now.getUTCHours() + tzOffset + 24) % 24;
}

export function isQuietHour(tzOffset: number, now: Date = new Date()): boolean {
  const h = localHour(tzOffset, now);
  return h >= 22 || h < 9;
}

/** Одно напоминание: due>0, last_active 24–72ч назад, reminders=1, не слали сегодня, не тихие часы. */
export function shouldRemind(u: ReminderUser, now: Date, dueCount: number): boolean {
  if (!u.reminders) return false;
  if (!u.level_start || !u.goal) return false;
  if (u.last_reminder_date === now.toISOString().slice(0, 10)) return false;
  if (isQuietHour(u.tz_offset ?? 3, now)) return false;
  if (dueCount <= 0) return false;
  if (!u.last_active_date) return false;
  const days = (now.getTime() - Date.parse(u.last_active_date + "T00:00:00Z")) / 86_400_000;
  return days >= 1 && days <= 3;
}

export function planText(due: number, hasLesson: boolean): string {
  const parts: string[] = [];
  if (hasLesson) parts.push("1 урок (~5 мин)");
  if (due > 0) parts.push(`${due} повторений`);
  return `Сегодня: ${parts.join(" + ") || "всё сделано"}.`;
}

/** Адаптивная ремедиация: grammar ref с ≥3 ошибками за 7 дней, не чаще 1 раза в 7 дней. */
export function findRemedialRef(db: { prepare: (sql: string) => { get: (...args: unknown[]) => unknown } }, tg: number, nowIso: string): string | null {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const row = db.prepare(`
    SELECT ref_id, COUNT(*) AS n FROM answers_log
    WHERE tg_id = ? AND kind = 'grammar' AND correct = 0 AND created_at >= ?
      AND ref_id NOT IN (SELECT rule_id FROM remedial_log WHERE tg_id = ? AND ts >= ?)
    GROUP BY ref_id HAVING n >= 3 ORDER BY n DESC, MAX(id) DESC LIMIT 1
  `).get(tg, since, tg, since) as { ref_id: string } | undefined;
  void nowIso;
  return row?.ref_id ?? null;
}
