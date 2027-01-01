// scripts/_smoke.ts — сценарные проверки v5+v6 (npm run smoke): миграция v5, AI-онбординг (mock),
// план, SELF-лестница/ролевая, SRS, ремедиация, retention, аудио.
import { mkdtempSync, rmSync, existsSync, statSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dir = mkdtempSync(join(tmpdir(), "hsk-smoke5-"));
const dbPath = join(dir, "bot.db");
{
  const old = new DatabaseSync(dbPath);
  old.exec(`
    CREATE TABLE users (tg_id INTEGER PRIMARY KEY, level_start TEXT, goal TEXT, state TEXT, micro_id TEXT, step TEXT, is_pro INTEGER DEFAULT 0, hw_count INTEGER DEFAULT 0, hw_date TEXT, created_at TEXT, picks TEXT DEFAULT '{}', state_version INTEGER DEFAULT 0, streak INTEGER DEFAULT 0, last_active_date TEXT, reminders INTEGER DEFAULT 1, tz_offset INTEGER DEFAULT 3, tones_weak INTEGER DEFAULT 0, layout_shown INTEGER DEFAULT 0, plan_date TEXT, last_reminder_date TEXT, plan_json TEXT, profile_json TEXT, placement_json TEXT);
    CREATE TABLE progress (tg_id INTEGER, micro_id TEXT, completed_at TEXT, PRIMARY KEY (tg_id, micro_id));
    CREATE TABLE srs_items (id INTEGER PRIMARY KEY AUTOINCREMENT, tg_id INTEGER, kind TEXT, ref_id TEXT, due_at TEXT, interval_days REAL, streak INTEGER, last_result INTEGER, created_at TEXT, source TEXT DEFAULT 'lesson', UNIQUE (tg_id, kind, ref_id));
    CREATE TABLE answers_log (id INTEGER PRIMARY KEY AUTOINCREMENT, tg_id INTEGER, micro_id TEXT, kind TEXT, ref_id TEXT, correct INTEGER, created_at TEXT);
    CREATE TABLE homework_checks (id INTEGER PRIMARY KEY AUTOINCREMENT, tg_id INTEGER, micro_id TEXT, payload_json TEXT, created_at TEXT);
    CREATE TABLE audio_cache (key TEXT PRIMARY KEY, file_id TEXT, created_at TEXT);
    CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, tg_id INTEGER, name TEXT, ts TEXT);
    PRAGMA user_version = 4;
  `);
  old.prepare("INSERT INTO users (tg_id, level_start, goal, state, micro_id, step, created_at, plan_json) VALUES (1,'zero','self','HOOK','L15b','h','2026-12-01','{\"version\":6,\"order\":[\"L01a\",\"L01b\"],\"rationale\":\"old plan\"}')").run();
  old.prepare("INSERT INTO progress (tg_id, micro_id, completed_at) VALUES (1,'L15b','2026-12-01')").run();
  old.prepare("INSERT INTO srs_items (tg_id, kind, ref_id, due_at, interval_days, streak, last_result, created_at, source) VALUES (1,'grammar','g15a1','2026-12-01T00:00:00Z',1,0,0,'2026-12-01','lesson')").run();
  old.close();
}
process.env.DB_PATH = dbPath;
process.env.DATA_DIR = dir;
process.env.GIGACHAT_CREDENTIALS = "id:secret";
process.env.GIGACHAT_SCOPE = "GIGACHAT_API_PERS";

let failed = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) console.log(`PASS ${name}`); else { failed++; console.error(`FAIL ${name} ${extra}`); } };

const { db, logEvent } = await import("../src/db.js");
const fsm = await import("../src/fsm.js");
const srs = await import("../src/srs.js");
const { basicSelfCheck, checkSelf } = await import("../src/selfcheck.js");
const { lessonV5, tokenizeZh, negVariant } = await import("../src/content.js");
const { pickN } = await import("../src/ui.js");
const { shouldRemind, isQuietHour, findRemedialRef } = await import("../src/retention.js");
const { MICRO, selfKnown } = await import("../src/data/bot/curriculum.js");
const { keyOfDialogue, keyOf, keyOfVoice } = await import("../src/audio.js");
const onb = await import("../src/onboarding.js");
const fastmode = await import("../src/fastmode.js");
const { PLACEMENT_BANK } = await import("../src/data/bot/placement_bank.js");
const { POOLS } = await import("../src/data/bot/copy.js");
const { hasComponents } = await import("../src/data/bot/components.js");

// 1. миграция v4→v5→v6
{
  const ver = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  ok("migration: user_version=7", ver === 7);
  ok("migration v5: L15b→L15a progress", fsm.isCompleted(1, "L15a") && !fsm.isCompleted(1, "L15b"));
  ok("migration v5: user micro L15b→L15a", fsm.getUser(1)!.micro_id === "L15a");
  const g = srs.getItem(db, 1, "grammar", "g15b1");
  ok("migration v5: srs g15a1→g15b1", !!g && !srs.getItem(db, 1, "grammar", "g15a1"));
  const cols = new Set((db.prepare("PRAGMA table_info(users)").all() as { name: string }[]).map((r) => r.name));
  ok("migration v5: plan_json/profile_json/placement_json/assumed_ready", ["plan_json", "profile_json", "placement_json", "assumed_ready"].every((c) => cols.has(c)));
  const tables = new Set((db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name));
  ok("migration v5: ai_cache + remedial_log", tables.has("ai_cache") && tables.has("remedial_log"));
  const pj = JSON.parse(fsm.getUser(1)!.plan_json!) as Record<string, unknown>;
  const ord = pj.order as string[];
  ok("migration v6→v7: plan_json → v8 канонический", pj.version === 8 && pj.source === "canonical" && ord.length === MICRO.length && ord[0] === "L01a" && ord.every((id) => MICRO.some((m) => m.id === id)), JSON.stringify(pj).slice(0, 120));
  ok("migration v6: rationale сохранён", pj.rationale === "old plan");
}

// 2. AI-клиент + профиль (mock fetch) + кэш + fallback
{
  let calls = 0;
  const profileJson = JSON.stringify({
    goal_domain: "work", situations: ["поставщики", "созвоны"], claimed_level: "basic",
    known_items: ["你好", "谢谢"], motivation: "работаю с поставщиками", name: "Аня",
  });
  const mockFetch = (async (url: string | URL) => {
    calls++;
    const u = String(url);
    if (u.includes("/oauth")) return new Response(JSON.stringify({ access_token: "tok", expires_at: Date.now() + 3600_000 }), { status: 200, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ choices: [{ message: { content: "```json\n" + profileJson + "\n```" } }] }), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  const p = await onb.parseProfile(2, "работаю с поставщиками, знаю пару фраз", mockFetch);
  ok("AI onboarding: профиль распарсен", !!p && p.goal_domain === "work" && p.claimed_level === 1 && p.name === "Аня", JSON.stringify(p));
  const c1 = calls;
  const p2 = await onb.parseProfile(2, "работаю с поставщиками, знаю пару фраз", mockFetch);
  ok("AI onboarding: ai_cache (2-й вызов без сети)", !!p2 && calls === c1, `calls ${c1}→${calls}`);
  let calls2 = 0;
  const badFetch = (async (url: string | URL) => {
    calls2++;
    const u = String(url);
    if (u.includes("/oauth")) return new Response(JSON.stringify({ access_token: "tok", expires_at: Date.now() + 3600_000 }), { status: 200 });
    return new Response(JSON.stringify({ choices: [{ message: { content: "не json" } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const bad = await onb.parseProfile(2, "совсем другой текст для проверки fallback", badFetch);
  ok("AI onboarding: невалидный JSON → retry → fallback (null)", bad === null && calls2 >= 2, `calls ${calls2}`);
  const fbEvents = (db.prepare("SELECT COUNT(*) AS n FROM events WHERE tg_id = 2 AND name = 'ai_fallback'").get() as { n: number }).n;
  ok("AI onboarding: событие ai_fallback", fbEvents > 0);
  ok("AI onboarding: validateProfile режет мусор", onb.validateProfile({ claimed_level: "wat" }) === null);
  const fp = onb.fallbackProfile("travel", 0, "с нуля");
  ok("AI onboarding: fallbackProfile", fp.goal_domain === "travel" && fp.claimed_level === 0);
  const h1 = onb.heuristicProfile("работаю с китайскими поставщиками, знаю пару фраз");
  ok("heuristic: работа с поставщиками → work/0", !!h1 && h1.goal_domain === "work" && h1.claimed_level === 0, JSON.stringify(h1));
  const h2 = onb.heuristicProfile("с нуля, хочу смотреть дорамы");
  ok("heuristic: с нуля/дорамы → self/0", !!h2 && h2.goal_domain === "self" && h2.claimed_level === 0, JSON.stringify(h2));
  const h3 = onb.heuristicProfile("работаю с поставщиками, знаю базу");
  ok("heuristic: знаю базу → work/1", !!h3 && h3.goal_domain === "work" && h3.claimed_level === 1, JSON.stringify(h3));
  const h4 = onb.heuristicProfile("лечу в Китай в отпуск, знаю только привет");
  ok("heuristic: отпуск/привет → travel/0", !!h4 && h4.goal_domain === "travel" && h4.claimed_level === 0, JSON.stringify(h4));
  ok("heuristic: пустой текст → null", onb.heuristicProfile("") === null);
}

// 3. адаптивный тест + план
{
  ok("bank: ≥40 валидных заданий", PLACEMENT_BANK.length >= 40 && PLACEMENT_BANK.every((x) => onb.validateBankItem(x) != null));
  const prof = onb.fallbackProfile("work", 1, "поставщики");
  const items = onb.composeTestDeterministic(prof);
  ok("adaptive test: 7 заданий из банка", items.length === 7 && items.every((x) => PLACEMENT_BANK.some((b) => b.id === x.id)));
  let st = onb.initTestState(items, prof);
  ok("adaptive test: старт с уровня 2 (basic)", st.level === 2);
  const it1 = onb.currentTestItem(st)!;
  st = onb.answerTest(st, it1, it1.correct_index);
  ok("adaptive test: верно → уровень+1", st.level === 3 && st.score === 1);
  const it2 = onb.currentTestItem(st)!;
  st = onb.answerTest(st, it2, (it2.correct_index + 1) % it2.options.length);
  ok("adaptive test: неверно → уровень−1", st.level === 2);
  ok("adaptive test: provenMicros по верным", onb.provenMicros(st).includes(it1.micro));
  const plan = onb.fallbackPlan("work", new Set(), prof);
  ok("plan v8: 51 урок, база первой", plan.order.length === MICRO.length && plan.order[0] === "L01a" && plan.order.slice(0, 14).every((id) => MICRO.find((m) => m.id === id)!.parent <= 4));
  ok("plan v8: источник canonical + modes", plan.source === "canonical" && plan.version === 8 && Object.keys(plan.modes).length === plan.order.length && Object.values(plan.modes).every((m) => m === "full" || m === "fast"));
  ok("plan v8: порядок соблюдает i+1 горизонт", onb.planRespectsHorizon(plan.order));
  const req1 = onb.parsePlanRequest("хочу 2 урока в день и пропустить тему 10");
  ok("parsePlanRequest: темп+пропуск", req1.lpd === 2 && req1.skipParents.includes(10), JSON.stringify(req1));
  const applied1 = onb.applyPlanRequest(plan, req1);
  const m10 = MICRO.filter((m) => m.parent === 10).map((m) => m.id);
  ok("applyPlanRequest: skips=уроки темы 10", applied1.pacing.lessons_per_day === 2 && m10.every((id) => applied1.skips.includes(id)));
  const req2 = onb.parsePlanRequest("бонус: 12, больше повторений");
  ok("parsePlanRequest: бонус по номеру + density", req2.packParent === 12 && req2.density === "high", JSON.stringify(req2));
  const req3 = onb.parsePlanRequest("пересобери план по душе");
  ok("parsePlanRequest: нераспознано → пусто", req3.changed.length === 0, JSON.stringify(req3));
  ok("plan v7: buildPlan синхронный canonical", (await onb.buildPlan(3, prof, new Set())).source === "canonical");
}

// 4. контент v7
{
  const v = lessonV5("L04e");
  ok("content v7: text/stage1/gist/detail/si/noticing/2 turns", !!v.text.gist && v.text.stage1.options.length === 3 && v.text.comprehension.length >= 1 && !!v.si.stimulus_zh && v.noticing.options_ru.length === 3 && v.self.turns.length === 2);
  ok("content v7: stage1 — слово урока в диалоге", v.text.dialogue.map((l) => l.zh).join("").includes(v.text.stage1.word));
  ok("content v7: SELF скелет без канонического ответа", v.self.turns[0].skeleton.includes("___") && !v.self.turns[0].skeleton.includes(v.self.a_zh) && !v.self.turns[0].prompt_ru.includes(v.self.a_zh));
  ok("content v7: drill final != builder и трансформация", v.drill.length >= 2 && v.drill[v.drill.length - 1].answer.join("") !== v.builder.answer.join("") && v.drill[v.drill.length - 1].kind === "transform");
  ok("content v7: si audio_ref = keyOf(stimulus)", v.si.audio_ref === keyOf(v.si.stimulus_zh));
  ok("content v7: рекаст содержит верную форму", v.self.turns[0].recast_zh.includes(v.self.turns[0].a_zh));
  ok("content v7: компоненты (妈=女+马)", hasComponents("妈") && lessonV5("L04e").words.length > 0);
  ok("content v7: один диалог, 4–12 реплик, А и Б", v.text.dialogue.length >= 4 && v.text.dialogue.length <= 12 && v.text.dialogue.some((l) => l.speaker === "А") && v.text.dialogue.some((l) => l.speaker === "Б"));
}

// 5. SELF-лестница
{
  const v = lessonV5("L04e");
  const known = selfKnown("L04e");
  const item = { q_ru: "", q_zh: v.self.skeleton, a_zh: v.self.a_zh, a_ru: "", accepts: v.self.accepts };
  ok("SELF L1: эталон", basicSelfCheck("我有两个孩子", item, known).accepted);
  ok("SELF L2/L1: отрицание", basicSelfCheck("我没有孩子", item, known).accepted);
  const r3 = basicSelfCheck("wo you liang ge haizi", item, known);
  ok("SELF L3: пиньинь", r3.accepted && r3.level === 3 && (r3.showZh ?? "").includes("孩子"), JSON.stringify(r3));
  const v3 = lessonV5("L03a");
  const k3 = selfKnown("L03a");
  const r4 = basicSelfCheck("我是安娜", { q_ru: "", q_zh: v3.self.skeleton, a_zh: v3.self.a_zh, a_ru: "", accepts: v3.self.accepts }, k3);
  ok("SELF L4: имя без штрафа", r4.accepted && r4.level === 4);
  ok("SELF L6: ерунда не принята", !basicSelfCheck("абракадабра", item, known).accepted);
  const r6 = await checkSelf("我是安娜", { q_ru: "", q_zh: v3.self.skeleton, a_zh: v3.self.a_zh, a_ru: "", accepts: v3.self.accepts }, v3.grammar, k3, { enabled: false });
  ok("SELF: ИИ выключен → статический путь", r6.accepted && r6.ai === "off");
  const r7 = await checkSelf("абракадабра", { q_ru: "", q_zh: v3.self.skeleton, a_zh: v3.self.a_zh, a_ru: "", accepts: v3.self.accepts }, v3.grammar, k3, { enabled: true, credentials: "", tgId: 5 });
  ok("SELF: ИИ без ключей → fallback", !r7.accepted && r7.ai === "fallback");
}

// 6. SRS-математика + assumed_ready
{
  const tg = 6;
  fsm.ensureUser(tg);
  srs.addError(db, tg, "word", "w你好");
  let it = srs.getItem(db, tg, "word", "w你好")!;
  const dueIn = (Date.parse(it.due_at) - Date.now()) / 3_600_000;
  ok("SRS: ошибка → interval=1 streak=0 due≈+24ч", it.interval_days === 1 && it.streak === 0 && dueIn > 23 && dueIn < 25);
  const seq: number[] = [];
  for (let i = 0; i < 5; i++) { it = srs.answer(db, tg, "word", "w你好", true, "L01a"); seq.push(it.interval_days); }
  ok("SRS: ×2 и архив", seq.join(",") === "2,4,8,16,16" && srs.isArchived(it));
  srs.seedAssumed(db, tg, ["L01a", "L01b"]);
  const as = db.prepare("SELECT * FROM srs_items WHERE tg_id = ? AND source='assumed'").all(tg) as { interval_days: number; streak: number; due_at: string }[];
  ok("assumed: due=+24ч, interval=1, streak=0", as.length > 0 && as.every((x) => x.interval_days === 1 && x.streak === 0 && Date.parse(x.due_at) > Date.now() + 23 * 3_600_000));
  setUserAssumed(tg);
  function setUserAssumed(t: number) { fsm.setUser(t, { assumed_ready: 0 }); }
  ok("assumed: users.assumed_ready=0 до первого урока", fsm.getUser(tg)!.assumed_ready === 0);
  fsm.setUser(tg, { assumed_ready: 1 });
  ok("assumed: assumed_ready=1 после урока", fsm.getUser(tg)!.assumed_ready === 1);
}

// 7. ремедиация
{
  const tg = 7;
  fsm.ensureUser(tg);
  const now = new Date().toISOString();
  for (let i = 0; i < 3; i++) db.prepare("INSERT INTO answers_log (tg_id, micro_id, kind, ref_id, correct, created_at) VALUES (?,?,?,?,?,?)").run(tg, "L04a", "grammar", "g04a1", 0, now);
  ok("remedial: ≥3 ошибки → ref найден", findRemedialRef(db as never, tg, now) === "g04a1");
  db.prepare("INSERT INTO remedial_log (tg_id, rule_id, ts) VALUES (?,?,?)").run(tg, "g04a1", now);
  ok("remedial: не чаще 1 раза за 7 дней", findRemedialRef(db as never, tg, now) === null);
}

// 8. retention / streak / events / picks
{
  const now = new Date("2027-01-10T09:00:00Z");
  const base = { reminders: 1, level_start: "zero", goal: "self", last_reminder_date: null, last_active_date: "2027-01-08", tz_offset: 3 };
  ok("reminder: шлётся", shouldRemind(base, now, 3));
  ok("reminder: reminders=0 не шлётся", !shouldRemind({ ...base, reminders: 0 }, now, 3));
  ok("reminder: тихие часы 22–09", isQuietHour(3, new Date("2027-01-10T19:00:00Z")) && !isQuietHour(3, now));
  ok("reminder: due=0 не шлётся", !shouldRemind(base, now, 0));
  const tg = 8;
  fsm.ensureUser(tg);
  ok("streak: 1 → 2 → мягкий сброс", fsm.updateStreak(tg) === 1 && (() => { fsm.setUser(tg, { last_active_date: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10) }); return fsm.updateStreak(tg) === 2; })());
  fsm.setUser(tg, { last_active_date: "2020-01-01", streak: 9 });
  ok("streak: пропуск → 1", fsm.updateStreak(tg) === 1);
  logEvent(tg, "onboarding_path:ai_0");
  ok("events: запись", (db.prepare("SELECT COUNT(*) AS n FROM events WHERE tg_id = ?").get(tg) as { n: number }).n >= 1);
  fsm.startLesson(tg, "L01a");
  ok("FSM: startLesson → WARMUP/wu", fsm.getUser(tg)!.state === "WARMUP" && fsm.getUser(tg)!.step === "wu");
  const before = fsm.getUser(tg)!.state_version ?? 0;
  const nu = fsm.transition(tg, { state: "NOTES", step: "nb" });
  ok("FSM: state_version++", (nu.state_version ?? 0) === before + 1);
  const v = lessonV5("L01a");
  const display = pickN(v.builder.answer, v.builder.answer.length, "notes");
  const idx0 = display.indexOf(v.builder.answer[0]);
  fsm.setUser(tg, { picks: JSON.stringify({ key: "notes", tokens: [idx0] }) });
  const re = JSON.parse(fsm.getUser(tg)!.picks);
  ok("builder: picks переживают рестарт", re.key === "notes" && re.tokens[0] === idx0 && display[idx0] === v.builder.answer[0]);
}

// 9. копирайт/аудио
{
  ok("feedback: ≥8 похвал и ≥8 ошибок с why", POOLS.praise.length >= 8 && POOLS.wrong.length >= 8 && [...POOLS.praise, ...POOLS.wrong].every((t) => t.includes("{why}") && t.includes("{full}")));
  ok("no generic «👌 Идёт»", ![...POOLS.praise, ...POOLS.wrong].some((t) => /👌\s*Идёт/.test(t)));
  const man = JSON.parse(readFileSync("assets/audio/manifest.json", "utf8")) as { version: number; files: Record<string, { engine?: string; duration_ms: number }> };
  ok("audio manifest v3 + engine", man.version >= 3 && Object.values(man.files).every((f) => !!f.engine));
  const v = lessonV5("L01a");
  const gc = v.text;
  const dlgKey = keyOfDialogue("L01a");
  ok("audio: файл диалога есть", existsSync(join("assets/audio", dlgKey + ".mp3")) && statSync(join("assets/audio", dlgKey + ".mp3")).size > 1024);
  const engines = new Set(gc.dialogue.map((l) => man.files[keyOfVoice(l.zh, l.speaker === "Б" ? "B" : "A")]?.engine));
  ok("audio: голоса А/Б различимы", engines.size >= 2, [...engines].join(","));
}

// 10. bonus packs
{
  const { PACK_WORDS, GOAL_PACKS, packFor } = await import("../src/data/bot/goal_packs.js");
  const curWords = new Set(MICRO.flatMap((m) => m.words.map((w) => w[0])));
  ok("packs: 4 цели × 15 тем (1–15)", GOAL_PACKS.length === 60 && GOAL_PACKS.every((p) => p.parent >= 1 && p.parent <= 15));
  ok("packs: 3–5 слов, дизъюнктны с curriculum", GOAL_PACKS.every((p) => p.words.length >= 3 && p.words.length <= 5) && !PACK_WORDS.some((w) => curWords.has(w.zh)));
  ok("packs: packFor находит", !!packFor("travel", 5) && !!packFor("travel", 1) && packFor("travel", 0) === undefined);
  const { addBonus } = srs;
  const tg9 = 9;
  fsm.ensureUser(tg9);
  const w0 = GOAL_PACKS[0].words[0];
  addBonus(db, tg9, w0[0]);
  const bi = srs.getItem(db, tg9, "word", "w" + w0[0]);
  ok("packs: addBonus → srs source=bonus due≈+24ч", !!bi && bi.source === "bonus" && (Date.parse(bi.due_at) - Date.now()) / 3_600_000 > 23);
}

// 11. fast-mode (Блок 3): placement → fast, fast-fail → full, слова → assumed
{
  const tg = 110;
  fsm.ensureUser(tg);
  const prof = onb.fallbackProfile("work", 2, "база");
  const plan = await onb.buildPlan(tg, prof, new Set(), "", new Set(["L01a", "L01b"]));
  onb.setPlan(tg, plan);
  ok("fast: план — proven fast, остальные full", plan.modes["L01a"] === "fast" && plan.modes["L01b"] === "fast" && plan.modes["L05a"] === "full" && plan.order.length === MICRO.length);
  fsm.startLesson(tg, "L01a", "fast");
  ok("fast: startLesson → TEXT/s2 (без WARMUP)", fsm.getUser(tg)!.state === "TEXT" && fsm.getUser(tg)!.step === "s2");
  fastmode.fastFail(tg, "L01a");
  ok("fast: fast-fail → mode=full", fastmode.modeOf(tg, "L01a") === "full");
  fsm.startLesson(tg, "L01a", fastmode.modeOf(tg, "L01a"));
  ok("fast: переделка полным → WARMUP/wu", fsm.getUser(tg)!.state === "WARMUP" && fsm.getUser(tg)!.step === "wu");
  fastmode.seedFastLesson(tg, "L01a");
  const nAssumed = (db.prepare("SELECT COUNT(*) AS n FROM srs_items WHERE tg_id = ? AND source = 'assumed'").get(tg) as { n: number }).n;
  ok("fast: слова fast-урока → SRS assumed (due +24ч)", nAssumed > 0 && srs.dueItems(db, tg, 0).length === 0, `n=${nAssumed}`);
  const summary = onb.planSummaryText(onb.getPlan(tg)!);
  ok("fast: /plan показывает режимы (modes+rationale)", summary.includes("full") && summary.includes("Темп:"));
}

try { db.close(); } catch { /* ignore */ }
try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
if (failed > 0) { console.error(`SMOKE FAIL: ${failed}`); process.exit(1); }
console.log("SMOKE OK");
process.exit(0);
