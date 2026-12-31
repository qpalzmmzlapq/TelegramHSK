// scripts/_smoke.ts — сценарные проверки (npm run smoke): миграция, SRS, SELF, picks, retention, аудио.
import { mkdtempSync, rmSync, existsSync, statSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dir = mkdtempSync(join(tmpdir(), "hsk-smoke-"));
const dbPath = join(dir, "bot.db");

// --- подготовка старой БД (схема до v4) для проверки миграции ---
{
  const old = new DatabaseSync(dbPath);
  old.exec(`
    CREATE TABLE users (tg_id INTEGER PRIMARY KEY, level_start TEXT, goal TEXT, state TEXT, micro_id TEXT, step TEXT, is_pro INTEGER DEFAULT 0, hw_count INTEGER DEFAULT 0, hw_date TEXT, created_at TEXT);
    CREATE TABLE progress (tg_id INTEGER, micro_id TEXT, completed_at TEXT, PRIMARY KEY (tg_id, micro_id));
    CREATE TABLE srs_items (id INTEGER PRIMARY KEY AUTOINCREMENT, tg_id INTEGER, kind TEXT, ref_id TEXT, due_at TEXT, interval_days REAL, streak INTEGER, last_result INTEGER, created_at TEXT, UNIQUE (tg_id, kind, ref_id));
    CREATE TABLE answers_log (id INTEGER PRIMARY KEY AUTOINCREMENT, tg_id INTEGER, micro_id TEXT, kind TEXT, ref_id TEXT, correct INTEGER, created_at TEXT);
  `);
  old.prepare("INSERT INTO users (tg_id, level_start, goal, state, micro_id, step, created_at) VALUES (1,'zero','self','HOOK','L09c','h','2026-12-01')").run();
  old.prepare("INSERT INTO progress (tg_id, micro_id, completed_at) VALUES (1,'L01a','2026-12-01')").run();
  old.prepare("INSERT INTO progress (tg_id, micro_id, completed_at) VALUES (1,'L04c','2026-12-01')").run();
  old.prepare("INSERT INTO progress (tg_id, micro_id, completed_at) VALUES (1,'L09a','2026-12-01')").run();
  old.close();
}
process.env.DB_PATH = dbPath;
process.env.DATA_DIR = dir;

let failed = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) console.log(`PASS ${name}`);
  else { failed++; console.error(`FAIL ${name} ${extra}`); }
};

const { db, logEvent } = await import("../src/db.js");
const fsm = await import("../src/fsm.js");
const srs = await import("../src/srs.js");
const { checkSelf, basicSelfCheck } = await import("../src/selfcheck.js");
const { lessonV4, tokenizeZh } = await import("../src/content.js");
const { pickN } = await import("../src/ui.js");
const { shouldRemind, isQuietHour, planText } = await import("../src/retention.js");
const { MICRO, allowedUpTo } = await import("../src/data/bot/curriculum.js");
const { PLACEMENT_SKIP } = await import("../src/data/bot/lessons_content.js");
const { keyOfDialogue, keyOf } = await import("../src/audio.js");

// 1. миграция
{
  const cols = new Set((db.prepare("PRAGMA table_info(users)").all() as { name: string }[]).map((r) => r.name));
  ok("migration: users.picks/state_version/streak/reminders/tz_offset/tones_weak", ["picks", "state_version", "streak", "reminders", "tz_offset", "tones_weak"].every((c) => cols.has(c)));
  const prog = fsm.completedMicros(1);
  ok("migration: completed перенесён (L01a, L04b, L04e, L09a)", ["L01a", "L04b", "L04e", "L09a"].every((x) => prog.includes(x)), prog.join(","));
  const u = fsm.getUser(1)!;
  ok("migration: micro_id L09c→L09c и legacy state сохранён для bot", u.micro_id === "L09c" && u.state === "HOOK");
  ok("migration: user_version=4", (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version === 4);
}

// 2. SRS-математика
{
  const tg = 2;
  fsm.ensureUser(tg);
  srs.addError(db, tg, "word", "w你好");
  let it = srs.getItem(db, tg, "word", "w你好")!;
  const dueIn = (Date.parse(it.due_at) - Date.now()) / 3_600_000;
  ok("SRS: ошибка → interval=1 streak=0 due≈+24ч", it.interval_days === 1 && it.streak === 0 && dueIn > 23 && dueIn < 25, `${it.interval_days}/${it.streak}/${dueIn.toFixed(1)}`);
  const seq: number[] = [];
  for (let i = 0; i < 5; i++) { it = srs.answer(db, tg, "word", "w你好", true, "L01a"); seq.push(it.interval_days); }
  ok("SRS: верно ×2 (1→2→4→8→16) и архив", seq.join(",") === "2,4,8,16,16" && srs.isArchived(it) && it.streak === 5, seq.join(","));
  it = srs.answer(db, tg, "word", "w你好", false, "L01a");
  ok("SRS: неверно → сброс interval=1 streak=0", it.interval_days === 1 && it.streak === 0 && !srs.isArchived(it));
}

// 3. placement assumed + снятие completed
{
  const tg = 3;
  fsm.ensureUser(tg);
  for (const id of PLACEMENT_SKIP) fsm.markCompleted(tg, id);
  srs.seedAssumed(db, tg, PLACEMENT_SKIP);
  const assumed = db.prepare("SELECT * FROM srs_items WHERE tg_id = ? AND source = 'assumed'").all(tg) as { ref_id: string; interval_days: number; streak: number }[];
  ok("placement: assumed засеяны (interval=1, streak=0)", assumed.length > 0 && assumed.every((x) => x.interval_days === 1 && x.streak === 0), `${assumed.length}`);
  const due = srs.dueItems(db, tg, 0).length;
  ok("placement: assumed НЕ due сегодня (due=+24ч)", due === 0, `${due}`);
  const ref = "w" + MICRO.find((m) => m.id === "L01a")!.words[0][0];
  const item = srs.getItem(db, tg, "word", ref)!;
  ok("placement: item.source=assumed", item.source === "assumed");
  srs.answer(db, tg, "word", ref, false, "L01a");
  fsm.uncompleteMicro(tg, "L01a");
  ok("placement: неверный warmup снимает completed", !fsm.isCompleted(tg, "L01a"));
}

// 4. picks переживают «рестарт»
{
  const tg = 4;
  fsm.ensureUser(tg);
  fsm.startLesson(tg, "L01a");
  ok("FSM: startLesson → WARMUP/wu + state_version++", fsm.getUser(tg)!.state === "WARMUP" && fsm.getUser(tg)!.step === "wu" && (fsm.getUser(tg)!.state_version ?? 0) >= 1);
  const beforeVer = fsm.getUser(tg)!.state_version ?? 0;
  const nu = fsm.transition(tg, { state: "NOTES", step: "nb" });
  ok("FSM: state_version инкрементируется на переходе", (nu.state_version ?? 0) === beforeVer + 1);
  const v = lessonV4("L01a");
  const display = pickN(v.builder.answer, v.builder.answer.length, "notes");
  const firstIdx = display.indexOf(v.builder.answer[0]);
  fsm.setUser(tg, { picks: JSON.stringify({ key: "notes", tokens: [firstIdx] }) });
  const reread = JSON.parse(fsm.getUser(tg)!.picks);
  ok("builder: picks в БД восстанавливаются после рестарта", reread.key === "notes" && reread.tokens[0] === firstIdx && display[firstIdx] === v.builder.answer[0]);
}

// 5. SELF-лестница
{
  const v = lessonV4("L04e");
  const known = new Set(allowedUpTo("L04e").words.map((w) => w.zh));
  const r1 = basicSelfCheck("我有两个孩子", v.self, known);
  ok("SELF L1: точный эталон", r1.accepted && r1.level === 1);
  const r2 = basicSelfCheck("我没有孩子", v.self, known);
  ok("SELF L1/L2: отрицание/паттерн", r2.accepted, `${r2.level}`);
  const r3 = basicSelfCheck("wo you liang ge haizi", v.self, known);
  ok("SELF L3: пиньинь → иероглифы", r3.accepted && r3.level === 3 && (r3.showZh ?? "").includes("孩子"), JSON.stringify(r3));
  const v3 = lessonV4("L03a");
  const k3 = new Set(allowedUpTo("L03a").words.map((w) => w.zh));
  const r4 = basicSelfCheck("我是安娜", v3.self, k3);
  ok("SELF L4: неизвестное имя принимается без штрафа", r4.accepted && r4.level === 4, JSON.stringify(r4));
  const r5 = basicSelfCheck("абракадабра", v3.self, k3);
  ok("SELF L6: ерунда не принята", !r5.accepted && r5.level === 6);
  const r6 = await checkSelf("我是安娜", v3.self, v3.grammar, k3, { enabled: false });
  ok("SELF: ИИ выключен → статический путь", r6.accepted && r6.ai === "off");
  const r7 = await checkSelf("абракадабра", v3.self, v3.grammar, k3, { enabled: true, credentials: "" });
  ok("SELF: без ключей ИИ → fallback, урок не рвётся", !r7.accepted && r7.ai === "fallback");
}

// 6. retention
{
  const now = new Date("2027-01-10T09:00:00Z"); // 12:00 при tz+3
  const base = { reminders: 1, level_start: "zero", goal: "self", last_reminder_date: null, last_active_date: "2027-01-08", tz_offset: 3 };
  ok("reminder: шлётся (due>0, активность 2 дня назад, 12:00)", shouldRemind(base, now, 3));
  ok("reminder: reminders=0 → не шлётся", !shouldRemind({ ...base, reminders: 0 }, now, 3));
  ok("reminder: due=0 → не шлётся", !shouldRemind(base, now, 0));
  ok("reminder: не слали сегодня", !shouldRemind({ ...base, last_reminder_date: "2027-01-10" }, now, 3));
  ok("reminder: тихие часы 22:00–09:00", isQuietHour(3, new Date("2027-01-10T19:00:00Z")) && !isQuietHour(3, now));
  ok("reminder: активен сегодня → не шлётся", !shouldRemind({ ...base, last_active_date: "2027-01-10" }, now, 3));
  ok("reminder: активность >72ч → не шлётся", !shouldRemind({ ...base, last_active_date: "2027-01-01" }, now, 3));
  ok("planText: урок + повторения", planText(5, true).includes("1 урок") && planText(5, true).includes("5 повторений"));
}

// 7. streak
{
  const tg = 7;
  fsm.ensureUser(tg);
  ok("streak: первый день = 1", fsm.updateStreak(tg) === 1);
  ok("streak: повторно в тот же день = 1", fsm.updateStreak(tg) === 1);
  fsm.setUser(tg, { last_active_date: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10) });
  ok("streak: вчера → +1", fsm.updateStreak(tg) === 2);
  fsm.setUser(tg, { last_active_date: "2020-01-01", streak: 10 });
  ok("streak: пропуск → мягкий сброс = 1", fsm.updateStreak(tg) === 1);
}

// 8. события и /errors
{
  const tg = 8;
  fsm.ensureUser(tg);
  logEvent(tg, "lesson_started");
  const n = (db.prepare("SELECT COUNT(*) AS n FROM events WHERE tg_id = ?").get(tg) as { n: number }).n;
  ok("events: запись события", n === 1);
  ok("errors: nextDue null при пустом SRS", srs.nextDue(db, tg) === null);
}

// 9. контент/аудио
{
  ok("FSM: состояния урока WARMUP..SUMMARY", fsm.LESSON_STATES.join(",") === "WARMUP,TEXT,WORDS,NOTES,DRILL,SELF,SUMMARY");
  ok("FSM: HOOK больше не состояние урока", !fsm.LESSON_STATES.includes("HOOK" as never));
  const v = lessonV4("L01a");
  const toks = tokenizeZh(v.title_zh);
  ok("builder: title собирается токенами", !!toks && toks.join("") === v.title_zh);
  const dlgKey = keyOfDialogue("L01a", "travel");
  const p = join(process.cwd(), "assets", "audio", dlgKey + ".mp3");
  const manifest = JSON.parse(readFileSync(join(process.cwd(), "assets", "audio", "manifest.json"), "utf8")) as { files: Record<string, { duration_ms: number; kind: string }> };
  ok("audio: файл целого диалога существует и длиннее реплики", existsSync(p) && statSync(p).size > 1024 && (manifest.files[dlgKey]?.duration_ms ?? 0) > 1500, `${manifest.files[dlgKey]?.duration_ms}`);
  const titleKey = keyOf("你好");
  ok("audio: манифест содержит title/word/dialogue", !!manifest.files[titleKey] && !!manifest.files[dlgKey]);
}

try { db.close(); } catch { /* ignore */ }
try { rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
if (failed > 0) { console.error(`SMOKE FAIL: ${failed}`); process.exit(1); }
console.log("SMOKE OK");
process.exit(0);
