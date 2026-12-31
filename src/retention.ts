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
