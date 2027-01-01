// scripts/_test_unit.ts — flow v8, Блок 3: юнит-тесты fast-mode (npm run test).
// Быстрый урок TEXT+detail→SI→DRILL→SELF; fast-fail (ошибка SI/DRILL) → mode=full,
// completed снят, переделка; слова fast-урока → SRS assumed; /plan <текст> детерминированно.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "hsk-unit-"));
const dbPath = join(dir, "bot.db");
process.env.DB_PATH = dbPath;
process.env.DATA_DIR = dir;

let failed = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) console.log(`PASS ${name}`);
  else { failed++; console.error(`FAIL ${name} ${extra}`); }
};

const { db } = await import("../src/db.js");
const fsm = await import("../src/fsm.js");
const srs = await import("../src/srs.js");
const onb = await import("../src/onboarding.js");
const fast = await import("../src/fastmode.js");
const { MICRO, microById } = await import("../src/data/bot/curriculum.js");

// 1. план v8: placement proven → fast, остальные → full (темы не режутся)
{
  const prof = onb.fallbackProfile("work", 2, "уверенная база");
  const plan = onb.fallbackPlan("work", new Set(), prof, new Set(["L01a", "L02c", "L04e"]));
  ok("plan: version 8, порядок = все grammar-micro", plan.version === 8 && plan.order.length === MICRO.length);
  ok("plan: proven → fast, unproven → full",
    plan.modes["L01a"] === "fast" && plan.modes["L02c"] === "fast" && plan.modes["L04e"] === "fast"
    && plan.modes["L01b"] === "full" && plan.modes["L05a"] === "full"
    && Object.values(plan.modes).filter((m) => m === "fast").length === 3);
  const none = onb.fallbackPlan("work", new Set(), prof);
  ok("plan: без proven — все full", Object.values(none.modes).every((m) => m === "full"));
  const bp = await onb.buildPlan(1, prof, new Set(), "", new Set(["L01a"]));
  ok("plan: buildPlan проходит fastMicros (без ИИ)", bp.modes["L01a"] === "fast" && bp.modes["L02a"] === "full");
}

// 2. modesSummaryRu + planSummaryText (для /plan: modes + rationale)
{
  const prof = onb.fallbackProfile("work", 2, "");
  const plan = onb.fallbackPlan("work", new Set(), prof, ["L01a", "L01b"]);
  const s = onb.modesSummaryRu(plan);
  ok("modesSummaryRu: счёт fast/full + id", s.includes("fast: 2") && s.includes("L01a") && s.includes(`full: ${MICRO.length - 2}`), s);
  const t = onb.planSummaryText(plan);
  ok("planSummaryText: режимы + темп", t.includes("Режимы:") && t.includes("Темп:") && t.includes("L01a"), t.slice(0, 120));
  const fullOnly = onb.modesSummaryRu(onb.fallbackPlan("self", new Set(), prof));
  ok("modesSummaryRu: без fast — все full", fullOnly.startsWith(`full: все ${MICRO.length}`), fullOnly);
}

// 3. startLesson: fast → TEXT/s2 (без WARMUP), full (default) → WARMUP/wu
{
  const tg = 100;
  fsm.ensureUser(tg);
  fsm.startLesson(tg, "L02a", "fast");
  let u = fsm.getUser(tg)!;
  ok("startLesson fast: TEXT/s2", u.state === "TEXT" && u.step === "s2" && u.micro_id === "L02a");
  fsm.startLesson(tg, "L02a");
  u = fsm.getUser(tg)!;
  ok("startLesson full (default): WARMUP/wu", u.state === "WARMUP" && u.step === "wu");
}

// 4. fast-fail → full: mode=full, completed снят, план персистится, событие
{
  const tg = 101;
  fsm.ensureUser(tg);
  const prof = onb.fallbackProfile("work", 2, "");
  const plan = onb.fallbackPlan("work", new Set(), prof, new Set(["L02a", "L03a"]));
  onb.setPlan(tg, plan);
  // пользователь прошёл все уроки до L02a
  const idxL02a = plan.order.indexOf("L02a");
  const prevDone = new Set(plan.order.slice(0, idxL02a));
  for (const pid of prevDone) fsm.markCompleted(tg, pid);
  fsm.markCompleted(tg, "L02a"); // симуляция: fast-урок уже был засчитан
  ok("fastFail precondition: fast + completed", fast.modeOf(tg, "L02a") === "fast" && fsm.isCompleted(tg, "L02a"));
  fast.fastFail(tg, "L02a");
  ok("fastFail: mode=full", fast.modeOf(tg, "L02a") === "full");
  ok("fastFail: completed снят", !fsm.isCompleted(tg, "L02a"));
  ok("fastFail: план в БД обновлён, чужие уроки не тронуты",
    onb.getPlan(tg)!.modes["L02a"] === "full" && onb.getPlan(tg)!.modes["L03a"] === "fast"
    && onb.getPlan(tg)!.order.length === MICRO.length);
  const ev = db.prepare("SELECT COUNT(*) AS n FROM events WHERE tg_id = ? AND name = ?").get(tg, "fast_fail:L02a") as { n: number };
  ok("fastFail: событие fast_fail:L02a", ev.n === 1);
  // переделка: следующий урок по плану снова L02a (completed снят)
  const next = onb.nextPlannedLesson(tg, "work", prevDone);
  ok("fastFail: урок вернётся в план (next = L02a)", next === "L02a", String(next));
}

// 5. fast-fail посреди урока (completed нет) — без падения, mode=full
{
  const tg = 102;
  fsm.ensureUser(tg);
  const plan = onb.fallbackPlan("self", new Set(), onb.fallbackProfile("self", 1, ""), new Set(["L04e"]));
  onb.setPlan(tg, plan);
  fast.fastFail(tg, "L04e");
  ok("fastFail mid-lesson: mode=full, completed остаётся снятым",
    fast.modeOf(tg, "L04e") === "full" && !fsm.isCompleted(tg, "L04e"));
  // fast-fail без плана — тоже не падает
  const tg2 = 1021;
  fsm.ensureUser(tg2);
  fast.fastFail(tg2, "L05a");
  ok("fastFail без плана: не падает, mode=full по умолчанию", fast.modeOf(tg2, "L05a") === "full");
}

// 6. fast-урок завершён: слова+правила → SRS source=assumed, due≈+24ч
{
  const tg = 103;
  fsm.ensureUser(tg);
  const m = microById("L02a")!;
  const expected = m.words.length + m.grammar.length;
  fast.seedFastLesson(tg, "L02a");
  const rows = db.prepare("SELECT * FROM srs_items WHERE tg_id = ? AND source = 'assumed'").all(tg) as { ref_id: string; due_at: string; interval_days: number; streak: number }[];
  ok("seedFastLesson: слова+правила урока в SRS", rows.length === expected, `rows=${rows.length} expected=${expected}`);
  ok("seedFastLesson: due≈+24ч, interval=1, streak=0",
    rows.every((r) => Date.parse(r.due_at) > Date.now() + 23 * 3_600_000 && r.interval_days === 1 && r.streak === 0));
  ok("seedFastLesson: ref id валидны (w…/g…)", rows.every((r) => r.ref_id.startsWith("w") || r.ref_id.startsWith("g")));
  // гейт «проверка со 2-го урока»: до первого completed assumed-повторения не выдаются (due +24ч)
  ok("assumed: пока не due — dueItems пуст (проверка со 2-го урока)", srs.dueItems(db, tg, 0).length === 0);
  // после первого урока assumed_ready=1 и due наступил → assumed видны в due-выборке
  fsm.setUser(tg, { assumed_ready: 1 });
  db.prepare("UPDATE srs_items SET due_at = ? WHERE tg_id = ?").run(new Date(Date.now() - 3_600_000).toISOString(), tg);
  const dueNow = srs.dueItems(db, tg, 0).filter((r) => r.source === "assumed");
  ok("assumed: после due попадают в повторение", dueNow.length === expected, `due=${dueNow.length}`);
}

// 7. getPlan roundtrip: modes персистятся (fast не теряется после чтения)
{
  const tg = 105;
  fsm.ensureUser(tg);
  const plan = onb.fallbackPlan("travel", new Set(), onb.fallbackProfile("travel", 2, ""), ["L01a"]);
  onb.setPlan(tg, plan);
  const got = onb.getPlan(tg)!;
  ok("getPlan: modes персистятся", got.modes["L01a"] === "fast" && got.modes["L02a"] === "full" && got.version === 8);
}

// 8. /plan <текст> — детерминированно (без ИИ): парсер и применение
{
  const a = onb.parsePlanRequest("хочу 2 урока в день и больше повторений");
  const b = onb.parsePlanRequest("хочу 2 урока в день и больше повторений");
  ok("parsePlanRequest детерминированно", JSON.stringify(a) === JSON.stringify(b) && a.lpd === 2 && a.density === "high", JSON.stringify(a));
  const plan = onb.fallbackPlan("self", new Set(), onb.fallbackProfile("self", 1, ""));
  const p1 = onb.applyPlanRequest(plan, a);
  const p2 = onb.applyPlanRequest(plan, a);
  ok("applyPlanRequest детерминированно + pacing", JSON.stringify(p1) === JSON.stringify(p2) && p1.pacing.lessons_per_day === 2 && p1.pacing.review_density === "high");
  ok("applyPlanRequest не трогает modes", JSON.stringify(p1.modes) === JSON.stringify(plan.modes));
  const none = onb.parsePlanRequest("пересобери план по душе");
  ok("/plan нераспознано → без изменений", none.changed.length === 0);
}

try { db.close(); } catch { /* ignore */ }
try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
if (failed > 0) { console.error(`UNIT FAIL: ${failed}`); process.exit(1); }
console.log("UNIT OK");
process.exit(0);
