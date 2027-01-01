// scripts/metrics.ts — метрики удержания из таблицы events (npm run metrics).
import { db, DB_PATH } from "../src/db.js";

const now = Date.now();
const day = (ts: string) => ts.slice(0, 10);
const daysAgo = (n: number) => new Date(now - n * 86_400_000).toISOString().slice(0, 10);

const events = db.prepare("SELECT tg_id, name, ts FROM events ORDER BY id").all() as { tg_id: number; name: string; ts: string }[];
const users = db.prepare("SELECT tg_id, created_at, level_start FROM users").all() as { tg_id: number; created_at: string | null; level_start: string | null }[];

const activeByDay = new Map<string, Set<number>>();
const activeByUser = new Map<number, Set<string>>();
const stepFunnel = new Map<string, number>();
for (const e of events) {
  const d = day(e.ts);
  (activeByDay.get(d) ?? activeByDay.set(d, new Set()).get(d)!).add(e.tg_id);
  (activeByUser.get(e.tg_id) ?? activeByUser.set(e.tg_id, new Set()).get(e.tg_id)!).add(d);
  if (e.name.startsWith("step_")) stepFunnel.set(e.name, (stepFunnel.get(e.name) ?? 0) + 1);
  else if (e.name === "lesson_started") stepFunnel.set("lesson_started", (stepFunnel.get("lesson_started") ?? 0) + 1);
  else if (e.name === "self_submitted") stepFunnel.set("self_submitted", (stepFunnel.get("self_submitted") ?? 0) + 1);
  else if (e.name === "lesson_completed") stepFunnel.set("lesson_completed", (stepFunnel.get("lesson_completed") ?? 0) + 1);
}

const today = daysAgo(0);
const dau = activeByDay.get(today)?.size ?? 0;
const week = new Set<string>();
for (let i = 0; i < 7; i++) for (const u of activeByDay.get(daysAgo(i)) ?? []) week.add(String(u));
const wau = week.size;

const completedFirst = new Set<number>();
for (const e of events) if (e.name === "lesson_completed") completedFirst.add(e.tg_id);
const started = new Set<number>();
for (const e of events) if (e.name === "lesson_started") started.add(e.tg_id);
const activation = started.size ? Math.round((100 * completedFirst.size) / started.size) : 0;

function retention(days: number): string {
  const cohort = users.filter((u) => u.created_at && day(u.created_at) <= daysAgo(days));
  if (cohort.length === 0) return "n/a";
  let retained = 0;
  for (const u of cohort) {
    if (!u.created_at) continue;
    const active = activeByUser.get(u.tg_id) ?? new Set();
    for (let i = 0; i <= days; i++) {
      if (active.has(new Date(Date.parse(day(u.created_at) + "T00:00:00Z") + i * 86_400_000).toISOString().slice(0, 10))) { retained++; break; }
    }
  }
  return `${Math.round((100 * retained) / cohort.length)}% (${retained}/${cohort.length})`;
}

console.log(`DB: ${DB_PATH}`);
console.log(`DAU: ${dau} | WAU: ${wau} | пользователей: ${users.length}`);
console.log(`Активация (дошли до конца 1-го урока): ${activation}% (${completedFirst.size}/${started.size})`);
console.log(`D1 retention (вернулись в день 1): ${retention(1)}`);
console.log(`D7 retention (вернулись в течение 7 дней): ${retention(7)}`);
console.log("Воронка шагов:");
for (const k of ["lesson_started", "self_submitted", "lesson_completed"]) console.log(`  ${k}: ${stepFunnel.get(k) ?? 0}`);
const ai = events.filter((e) => e.name.startsWith("ai_self_verdict")).reduce((m, e) => { m[e.name] = (m[e.name] ?? 0) + 1; return m; }, {} as Record<string, number>);
if (Object.keys(ai).length) console.log("AI_SELF вердикты:", ai);
const rem = events.filter((e) => e.name === "reminder_sent").length;
console.log(`Напоминаний отправлено: ${rem}`);
const onb = events.filter((e) => e.name.startsWith("onboarding_path")).reduce((m, e) => { m[e.name] = (m[e.name] ?? 0) + 1; return m; }, {} as Record<string, number>);
if (Object.keys(onb).length) console.log("Онбординг (пути):", onb);
const fails = events.filter((e) => e.name === "ai_fallback").length;
console.log(`AI fallback: ${fails}`);
const remd = events.filter((e) => e.name === "remedial_inserted").length;
console.log(`Адаптивная ремедиация вставлена: ${remd}`);
