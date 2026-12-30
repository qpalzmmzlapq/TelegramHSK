// scripts/_smoke.ts — юнит-подобная проверка (приёмка п.4). Запуск:
// DB_PATH=/tmp/vika-smoke.db npx tsx scripts/_smoke.ts
import assert from "node:assert";
import { db } from "../src/db.js";
import { addError, dueItems, getItem, answer, isArchived } from "../src/srs.js";
import { ensureUser, getUser, hwCanCheck, hwConsume, lessonOrder, markParentsCompleted, firstIncomplete } from "../src/fsm.js";
import { MICRO, allowedUpTo } from "../src/data/bot/curriculum.js";

// 1) allowedUpTo(L03b) содержит слова L01a..L03b
{
  const ids = ["L01a", "L01b", "L02a", "L02b", "L03a", "L03b"];
  const baseWords = MICRO.filter((m) => ids.includes(m.id)).flatMap((m) => m.words.map((w) => w[0]));
  const allowed = new Set(allowedUpTo("L03b").words.map((w) => w.zh));
  for (const w of baseWords) assert(allowed.has(w), `allowedUpTo(L03b) не содержит "${w}"`);
  console.log(`[1] allowedUpTo(L03b) ⊇ слов L01a..L03b (${baseWords.length}) OK`);
}

// 2) SRS: ошибка → srs_items; верно → удвоение; неверно → сброс; архив
{
  const tg = 999_001;
  db.prepare("DELETE FROM srs_items WHERE tg_id=?").run(tg);
  ensureUser(tg);
  addError(db, tg, "word", "w你好");
  const it = getItem(db, tg, "word", "w你好");
  assert(it, "addItem не создал запись");
  assert.strictEqual(it.interval_days, 1);
  assert.strictEqual(it.streak, 0);
  assert.strictEqual(dueItems(db, tg, 0).length, 0, "due в будущем не должен выбираться");
  db.prepare("UPDATE srs_items SET due_at=? WHERE tg_id=?").run(new Date(Date.now() - 1000).toISOString(), tg);
  assert.strictEqual(dueItems(db, tg, 0).length, 1, "due в прошлом не выбран");
  const r1 = answer(db, tg, "word", "w你好", true, "L01a");
  assert.strictEqual(r1.interval_days, 2);
  assert.strictEqual(r1.streak, 1);
  const r2 = answer(db, tg, "word", "w你好", true, "L01a");
  assert.strictEqual(r2.interval_days, 4);
  assert.strictEqual(r2.streak, 2);
  const r3 = answer(db, tg, "word", "w你好", false, "L01a");
  assert.strictEqual(r3.interval_days, 1);
  assert.strictEqual(r3.streak, 0);
  let r4 = r3;
  for (let i = 0; i < 4; i++) r4 = answer(db, tg, "word", "w你好", true, "L01a");
  assert.strictEqual(r4.interval_days, 16);
  assert.strictEqual(r4.streak, 4);
  assert(isArchived(r4), "item (16,4) должен быть в архиве");
  assert.strictEqual(dueItems(db, tg, 0).length, 0, "архивный не показывается в warmup");
  const logs = db.prepare("SELECT COUNT(*) AS n FROM answers_log WHERE tg_id=?").get(tg) as { n: number };
  assert(logs.n >= 7, "answers_log не пишется");
  console.log(`[2] SRS: addError/удвоение/сброс/архив (logs=${logs.n}) OK`);
}

// 3) лимит ДЗ: 3/сутки, 4-я попытка — нет
{
  const tg = 999_002;
  ensureUser(tg);
  db.prepare("UPDATE users SET hw_count=0, hw_date=NULL WHERE tg_id=?").run(tg);
  assert.strictEqual(hwCanCheck(getUser(tg)!), true);
  hwConsume(tg);
  assert.strictEqual(getUser(tg)!.hw_count, 1);
  hwConsume(tg);
  assert.strictEqual(getUser(tg)!.hw_count, 2);
  hwConsume(tg);
  assert.strictEqual(getUser(tg)!.hw_count, 3);
  assert.strictEqual(hwCanCheck(getUser(tg)!), false, "4-я попытка должна быть закрыта");
  console.log("[3] hw limit: 4-я попытка закрывается OK");
}

// 4) lessonOrder: база 1–4 у всех, далее порядок по цели
{
  const oSelf = lessonOrder("self");
  assert.deepStrictEqual(oSelf.slice(0, 8), ["L01a", "L01b", "L02a", "L02b", "L03a", "L03b", "L04a", "L04b"]);
  assert.strictEqual(oSelf.length, 30);
  const oTravel = lessonOrder("travel");
  assert.deepStrictEqual(oTravel.slice(8, 12), ["L07a", "L07b", "L08a", "L08b"]);
  const tg = 999_003;
  ensureUser(tg);
  db.prepare("DELETE FROM progress WHERE tg_id=?").run(tg);
  assert.strictEqual(firstIncomplete(tg, "travel"), "L01a");
  markParentsCompleted(tg, ["L01a", "L01b", "L02a", "L02b"]);
  assert.strictEqual(firstIncomplete(tg, "travel"), "L03a");
  console.log("[4] lessonOrder + placement-зачёт OK");
}

console.log("SMOKE OK");
process.exit(0);
