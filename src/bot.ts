// src/bot.ts — Вика: Telegram-бот HSK 1 (3.0). grammY, FSM, SRS, домашка, аудио.
import "dotenv/config";
import { Bot, Context, InlineKeyboard, Keyboard } from "grammy";
import { db, nowIso } from "./db.js";
import { dueItems, answer as srsAnswer, addError, kindOf } from "./srs.js";
import { runHomework } from "./homework.js";
import {
  esc, hash, rotate, pickN, grammarCard, lessonHeader,
  optionsIkb, nextIkb, goalIkb, levelIkb, toneIkb,
} from "./ui.js";
import { sendAudio } from "./audio.js";
import { BOT_PROFILE, BTN, vika } from "./data/bot/copy.js";
import { MICRO, microById, WORD_INDEX, GRAMMAR_INDEX, allowedUpTo, type W } from "./data/bot/curriculum.js";
import { CONTENT, GOALS, GRAMMAR_EX, PLACEMENT_WORDS, TONE_PY, TONE_ZH, type Goal } from "./data/bot/lessons_content.js";
import {
  ensureUser, getUser, setUser, firstIncomplete, markCompleted, markParentsCompleted,
  startLesson, hwCanCheck, hwConsume, progressStats, GOAL_LABEL, LESSON_STATES, type UserRow,
} from "./fsm.js";

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error("BOT_TOKEN не задан в .env");
  process.exit(1);
}

const bot = new Bot(BOT_TOKEN);
const uid = (ctx: Context) => ctx.from!.id;
const mid = (ctx: Context) => ctx.message?.message_id ?? ctx.callbackQuery?.message?.message_id ?? 0;

// Все слова базы (для дистракторов)
const ALL_WORDS: W[] = [...new Map(MICRO.flatMap((m) => m.words).map((w) => [w[0], w])).values()];

// Выборки токенов builder'а (в памяти; при рестарте /today перерисовывает шаг)
const picks = new Map<string, number[]>();

const menu = new Keyboard()
  .text(BTN.today)
  .text(BTN.progress)
  .text(BTN.errors);

const ikb = (...rows: [string, string][]) => {
  const k = new InlineKeyboard();
  for (const r of rows) k.text(r[0], r[1]).row();
  return k;
};

const replyHtml = (ctx: Context, text: string, markup?: Keyboard | InlineKeyboard): Promise<void> =>
  ctx.reply(text, { parse_mode: "HTML", reply_markup: markup as never }) as unknown as Promise<void>;

const V = (ctx: Context, key: string, vars: Record<string, string | number> = {}) =>
  vika(key, vars, uid(ctx), mid(ctx));

// ---------- детерминированные варианты ответов ----------

function wordOptions(refId: string): { opts: string[]; correct: number } {
  const w = WORD_INDEX[refId];
  const base = [w[2], ...pickN(ALL_WORDS.filter((x) => x[2] !== w[2]), 3, refId + "d").map((x) => x[2])];
  const order = hash(refId) % 4;
  return { opts: rotate(base, order), correct: (4 - order) % 4 };
}

function grammarOptions(refId: string): { opts: string[]; correct: number } {
  const ex = GRAMMAR_EX[refId];
  const base = ex ? [ex.correct, ...ex.wrong] : ["—", "—", "—", "—"];
  const order = hash(refId) % 4;
  return { opts: rotate(base, order), correct: (4 - order) % 4 };
}

/** Варианты иероглифами: «как по-китайски: …?» (производство, как в домашке). refId — без префикса «w». */
function wordOptionsZh(refId: string): { opts: string[]; correct: number } {
  const w = WORD_INDEX["w" + refId];
  const base = [w[0], ...pickN(ALL_WORDS.filter((x) => x[0] !== w[0] && x[2] !== w[2]), 3, refId + "zh").map((x) => x[0])];
  const order = hash(refId + "z") % 4;
  return { opts: rotate(base, order), correct: (4 - order) % 4 };
}

function placementOptions(q: number): { opts: string[]; correct: number; word: W } {
  const zh = PLACEMENT_WORDS[q];
  const word = ALL_WORDS.find((w) => w[0] === zh) ?? [zh, "", "?"];
  const base = [word[2], ...pickN(ALL_WORDS.filter((x) => x[0] !== zh && x[2] !== word[2]), 3, "pl" + q).map((x) => x[2])];
  const order = hash(zh + "o") % 4;
  return { opts: rotate(base, order), correct: (4 - order) % 4, word };
}

function zeroSeq(tg: number): number[] {
  const base = [0, 1, 2, 3, hash(String(tg) + "e") % 4];
  return rotate(base, hash(String(tg) + "s") % 5);
}

// ---------- онбординг ----------

async function showLevel(ctx: Context): Promise<void> {
  await replyHtml(ctx, V(ctx, "start"), levelIkb());
}

async function showGoal(ctx: Context): Promise<void> {
  await replyHtml(ctx, V(ctx, "goal"), goalIkb());
}

async function placementQuestion(ctx: Context, q: number): Promise<void> {
  const { opts, word } = placementOptions(q);
  await replyHtml(ctx, `${V(ctx, "placement_q", { zh: word[0], py: word[1] })} (${q + 1}/5)`,
    optionsIkb(opts, (o) => `a:PL:${q}:${o}`));
}

function placementDone(ctx: Context, u: UserRow, score: number): Promise<void> {
  if (score >= 4) markParentsCompleted(u.tg_id, ["L01a", "L01b", "L02a", "L02b"]);
  setUser(u.tg_id, { state: "ONBOARD_GOAL", step: null });
  return (async () => {
    await replyHtml(ctx, V(ctx, score >= 4 ? "placement_pass" : "placement_fail", { score }));
    await showGoal(ctx);
  })();
}

// ---------- ZERO_MODULE ----------

async function renderZero(ctx: Context, u: UserRow): Promise<void> {
  const st = u.step ?? "z0";
  if (st === "z0") {
    await replyHtml(ctx, `${V(ctx, "zero")}\n\n${V(ctx, "zero_card")}`);
    for (let i = 0; i < TONE_ZH.length; i++) {
      await sendAudio(ctx, TONE_ZH[i], `🔊 Аудио не загрузилось: слог «ма», тон ${i + 1} (${TONE_PY[i]})`,
        `Слог «ма», тон ${i + 1} (${TONE_PY[i]})`);
    }
    await replyHtml(ctx, "Понял(а)? Проверим на слух.", nextIkb("Поехали", "z:0:0"));
  } else if (st.startsWith("zq:")) {
    const i = parseInt(st.split(":")[1], 10);
    const seq = zeroSeq(u.tg_id);
    await replyHtml(ctx, `${V(ctx, "tone_test")} (${i + 1}/5)`);
    await sendAudio(ctx, TONE_ZH[seq[i]], `🔊 Аудио не загрузилось: слог «ма» (${TONE_PY[seq[i]]})`, "Слог «ма»");
    await replyHtml(ctx, "Какой тон?", toneIkb());
  } else if (st === "zp") {
    await replyHtml(ctx, V(ctx, "kb_note"));
    await replyHtml(ctx, "Раскладку настроил(а)?", nextIkb(BTN.zero_go, "z:done"));
  }
}

async function onTone(ctx: Context, idxStr: string): Promise<void> {
  const u = ensureUser(uid(ctx));
  const st = u.step ?? "zq:0:0";
  const i = parseInt(st.split(":")[1], 10);
  const score = parseInt(st.split(":")[2] ?? "0", 10);
  const seq = zeroSeq(u.tg_id);
  const target = seq[i];
  const ok = parseInt(idxStr, 10) === target;
  const sc = score + (ok ? 1 : 0);
  await replyHtml(ctx, V(ctx, ok ? "tone_ok" : "tone_wrong", { tone: target + 1 }));
  if (i + 1 < seq.length) {
    setUser(u.tg_id, { step: `zq:${i + 1}:${sc}` });
    await renderZero(ctx, getUser(u.tg_id)!);
  } else if (sc >= 4) {
    setUser(u.tg_id, { step: "zp" });
    await replyHtml(ctx, V(ctx, "tone_pass", { score: sc }));
    await renderZero(ctx, getUser(u.tg_id)!);
  } else {
    await replyHtml(ctx, V(ctx, "tone_fail", { score: sc }));
    for (let i2 = 0; i2 < TONE_ZH.length; i2++) {
      await sendAudio(ctx, TONE_ZH[i2], `🔊 Аудио не загрузилось: тон ${i2 + 1} (${TONE_PY[i2]})`,
        `Тон ${i2 + 1} (${TONE_PY[i2]})`);
    }
    await replyHtml(ctx, "Повторим?", nextIkb("Попробовать ещё раз", "z:0:0"));
  }
}

// ---------- SRS-вопросы (warmup / free) ----------

function parseStepRefs(step: string): { idx: number; score: number; refs: string[] } {
  const m = step.match(/^[a-z]+:(\d+):(\d+)\|(.*)$/);
  if (!m) return { idx: 0, score: 0, refs: [] };
  return { idx: parseInt(m[1], 10), score: parseInt(m[2], 10), refs: m[3].split(",") };
}

async function showSrsQuestion(ctx: Context, scope: "WU" | "SF", step: string): Promise<void> {
  const { idx, refs } = parseStepRefs(step);
  const ref = refs[idx];
  if (!ref) return;
  const kind = kindOf(ref);
  let text: string;
  if (kind === "word") {
    const w = WORD_INDEX[ref];
    text = V(ctx, "q_word", { zh: w[0], py: w[1] });
  } else {
    const g = GRAMMAR_INDEX[ref];
    text = V(ctx, "q_grammar", { g: g ? g.formula : ref });
  }
  const { opts } = kind === "word" ? wordOptions(ref) : grammarOptions(ref);
  await replyHtml(ctx, text, optionsIkb(opts, (o) => `a:${scope}:${idx}:${o}`));
}

async function renderWarmup(ctx: Context, u: UserRow): Promise<void> {
  const due = dueItems(db, u.tg_id, 3);
  if (due.length === 0) {
    setUser(u.tg_id, { step: "wd" });
    await replyHtml(ctx, V(ctx, "warmup_none"), nextIkb(BTN.next));
    return;
  }
  const refs = due.map((d) => d.ref_id);
  setUser(u.tg_id, { step: `w:0:0|${refs.join(",")}` });
  await replyHtml(ctx, V(ctx, "warmup"));
  await showSrsQuestion(ctx, "WU", `w:0:0|${refs.join(",")}`);
}

// ---------- урок: DIALOGUE / THEORY / PRACTICE / HOMEWORK ----------

// ---------- урок: DIALOGUE (слушаем → проверяем внимание) ----------

const DQ_OPTIONS = ["А", "Б", "Оба по очереди", "Никто"];

/** Детерминированная реплика, которую говорит ровно один спикер (вопрос «кто говорит»). */
function dialogueCheck(lines: { speaker: string; zh: string; py: string }[]) {
  const byText = new Map<string, Set<string>>();
  for (const l of lines) {
    const e = byText.get(l.zh) ?? new Set<string>();
    e.add(l.speaker);
    byText.set(l.zh, e);
  }
  const cands = lines.filter((l) => byText.get(l.zh)!.size === 1);
  if (cands.length === 0) return null;
  const line = cands[hash(lines.map((x) => x.speaker + x.zh).join("|")) % cands.length];
  return { zh: line.zh, py: line.py, speaker: line.speaker, correct: line.speaker === "А" ? 0 : 1 };
}

async function renderDialogue(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const c = CONTENT[u.micro_id!];
  const goal = (GOALS.includes(u.goal as Goal) ? u.goal : "self") as Goal;
  const lines = c.dialogue[goal];
  if ((u.step ?? "d:0") === "d:q") {
    await replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
    return;
  }
  await replyHtml(ctx, `${lessonHeader(m)}\n\n${V(ctx, "dialogue")}`);
  await replyHtml(ctx, lines.map((l) => `<b>${l.speaker}:</b> ${l.zh}\n<code>${l.py}</code>\n${l.ru}`).join("\n\n"));
  for (const l of lines) {
    await sendAudio(ctx, l.zh, `🔊 Аудио не загрузилось: ${l.zh} (<code>${l.py}</code>)`,
      `<b>${l.speaker}:</b> ${l.zh} <code>${l.py}</code>`);
  }
  const q = dialogueCheck(lines);
  if (q) {
    await replyHtml(ctx, V(ctx, "dq", { zh: q.zh, py: q.py }),
      optionsIkb(DQ_OPTIONS, (o) => `a:DQ:0:${o}`));
    return;
  }
  setUser(u.tg_id, { step: "d:q" });
  await replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
}

// ---------- урок: THEORY (правило → сразу проверка → слова → проверка) ----------

function wordQuizRefs(m: { id: string; words: [string, string, string][] }): string[] {
  if (m.words.length === 0) return [];
  const n = Math.min(2, m.words.length);
  return pickN(m.words, n, m.id + "wz").map((w) => w[0]);
}

async function theoryDone(ctx: Context): Promise<void> {
  await replyHtml(ctx, V(ctx, "theory_done"), nextIkb(BTN.next));
}

async function renderTheoryStep(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const step = u.step ?? "t:d";
  if (step === "t:v") return renderTheoryWords(ctx, u);
  if (step.startsWith("tw:")) {
    const i = parseInt(step.slice(3), 10);
    return renderWordQuiz(ctx, u, i);
  }
  if (step.startsWith("t:")) {
    const gidx = parseInt(step.slice(2), 10);
    if (gidx < m.grammar.length) return renderRule(ctx, u, gidx, gidx === 0);
    return theoryDone(ctx);
  }
  // t:d / legacy "t0" / неизвестное — теория показана, идём дальше
  return theoryDone(ctx);
}

async function renderRule(ctx: Context, u: UserRow, gidx: number, first: boolean): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const g = m.grammar[gidx];
  const ex = GRAMMAR_EX[g.id];
  if (first) {
    await replyHtml(ctx, `${lessonHeader(m)}\n\n${V(ctx, "theory")}`);
  }
  await replyHtml(ctx, `${V(ctx, "rule", { formula: g.formula })} <i>(${gidx + 1}/${m.grammar.length})</i>\n\n${grammarCard(g)}`);
  if (ex) {
    await replyHtml(ctx, `${V(ctx, "example", { example: ex.correct })}\n<code>${ex.correct}</code>`);
    const { opts } = grammarOptions(g.id);
    await replyHtml(ctx, V(ctx, "gq"), optionsIkb(opts, (o) => `a:TG:${gidx}:${o}`));
    return;
  }
  await replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
}

async function renderTheoryWords(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  if (m.words.length === 0) {
    setUser(u.tg_id, { step: "t:d" });
    return theoryDone(ctx);
  }
  await replyHtml(ctx, V(ctx, "vocab"));
  await replyHtml(ctx, m.words.map(([zh, py, ru]) => `<b>${zh}</b>  <code>${py}</code>\n${ru}`).join("\n\n"));
  for (const [zh, py] of m.words) {
    await sendAudio(ctx, zh, `🔊 Аудио не загрузилось: ${zh} (<code>${py}</code>)`, zh);
  }
  setUser(u.tg_id, { step: "tw:0" });
  return renderWordQuiz(ctx, u, 0);
}

async function renderWordQuiz(ctx: Context, u: UserRow, i: number): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const refs = wordQuizRefs(m);
  const ref = refs[i];
  if (!ref) return theoryDone(ctx);
  const w = WORD_INDEX["w" + ref];
  const { opts } = wordOptionsZh(ref);
  await replyHtml(ctx, `${V(ctx, "wq", { ru: w[2] })} (${i + 1}/${refs.length})`,
    optionsIkb(opts, (o) => `a:TW:${i}:${o}`));
}

async function renderPractice(ctx: Context, u: UserRow, i: number): Promise<void> {
  const c = CONTENT[u.micro_id!];
  if (i <= 2) {
    const li = c.listening[i];
    await replyHtml(ctx, `${V(ctx, "listening")} (${i + 1}/3)`);
    await sendAudio(ctx, li.audio_zh, `🔊 Аудио не загрузилось: ${li.audio_zh} (<code>${li.py}</code>)`, li.audio_zh);
    await replyHtml(ctx, "Что ты услышал?", optionsIkb(li.options_ru, (o) => `a:${u.micro_id}:L${i}:${o}`));
  } else {
    const bi = c.builder[i - 3];
    picks.set(`${u.tg_id}|${u.micro_id}|${i}`, []);
    const kb = new InlineKeyboard();
    bi.tokens.forEach((t, k) => {
      kb.text(t, `bi:${k}`);
      if (k % 3 === 2 || k === bi.tokens.length - 1) kb.row();
    });
    await replyHtml(ctx, `${V(ctx, "builder")} (${i - 2}/3)\n\nСобери: <b>${esc(bi.prompt_ru)}</b>`, kb);
  }
}

async function renderHomework(ctx: Context, u: UserRow): Promise<void> {
  const c = CONTENT[u.micro_id!];
  const i = parseInt((u.step ?? "hw:0").split(":")[1], 10);
  const task = c.homework[i];
  await replyHtml(ctx,
    `${V(ctx, "homework")} (${i + 1}/${c.homework.length})\n\nПереведи на китайский:\n<b>${esc(task.ru)}</b>\n\n<i>Иероглифами или пиньинем — как удобно.</i>`);
}

// ---------- SRS_FREE ----------

async function handleErrors(ctx: Context): Promise<void> {
  const u = ensureUser(uid(ctx));
  const due = dueItems(db, u.tg_id, 0).slice(0, 10);
  if (due.length === 0) {
    await replyHtml(ctx, V(ctx, "errors_empty"), menu);
    return;
  }
  const step = `sf:0:0|${due.map((d) => d.ref_id).join(",")}`;
  setUser(u.tg_id, { state: "SRS_FREE", step });
  await replyHtml(ctx, V(ctx, "srs_free"));
  await showSrsQuestion(ctx, "SF", step);
}

// ---------- завершение урока ----------

async function endLesson(ctx: Context, u: UserRow): Promise<void> {
  markCompleted(u.tg_id, u.micro_id!);
  const title = microById(u.micro_id!)?.title_ru ?? u.micro_id ?? "";
  const words = microById(u.micro_id!)?.words.length ?? 0;
  const next = firstIncomplete(u.tg_id, u.goal ?? "self");
  setUser(u.tg_id, { state: "PROGRESS", micro_id: null, step: null });
  if (next) {
    await replyHtml(ctx, V(ctx, "lesson_done", { micro: title, words }),
      ikb([BTN.new_lesson, "n:next"], [BTN.errors, "e:go"]));
  } else {
    await replyHtml(ctx, V(ctx, "all_done"), menu);
  }
}

// ---------- /progress ----------

async function handleProgress(ctx: Context): Promise<void> {
  const u = ensureUser(uid(ctx));
  const st = progressStats(u.tg_id);
  const weak = st.topWeak.slice(0, 3);
  const body = V(ctx, "progress", {
    lessons_done: `${st.micros}/${st.micros_total} (родителей ${st.parents}/${st.parents_total})`,
    words_done: st.words,
    words_total: st.words_total,
    accuracy: st.accuracy,
    weak: weak.length ? weak[0].label : "нет — отлично",
  });
  const weakList = weak.length ? "\n\nТоп слабых мест:\n" + weak.map((w) => "• " + w.label).join("\n") : "";
  await replyHtml(ctx, body + weakList, ikb([BTN.errors, "e:go"], [BTN.new_lesson, "n:next"]));
}

// ---------- submit домашки ----------

async function handleHomeworkSubmit(ctx: Context, u: UserRow, text: string): Promise<void> {
  const i = parseInt((u.step ?? "hw:0").split(":")[1], 10);
  const c = CONTENT[u.micro_id!];
  const task = c.homework[i];

  if (!hwCanCheck(u)) {
    db.prepare("INSERT INTO homework_checks (tg_id, micro_id, payload_json, created_at) VALUES (?, ?, ?, ?)")
      .run(u.tg_id, u.micro_id!, JSON.stringify({ task: task.ru, answer: text, note: "limit" }), nowIso());
    await replyHtml(ctx, V(ctx, "hw_limit"));
    await endLesson(ctx, u);
    return;
  }

  const res = await runHomework(String(u.tg_id), !!u.is_pro, u.micro_id!, [task.ru], text, ({ words, grammar }) => {
    for (const w of words) addError(db, u.tg_id, "word", w);
    for (const g of grammar) addError(db, u.tg_id, "grammar", g);
  });
  db.prepare("INSERT INTO homework_checks (tg_id, micro_id, payload_json, created_at) VALUES (?, ?, ?, ?)")
    .run(u.tg_id, u.micro_id!, JSON.stringify({ task: task.ru, answer: text, result: res.ok ? res.result : res.reason }), nowIso());

  if (res.ok) {
    hwConsume(u.tg_id);
    const r = res.result;
    let head: string;
    if (r.severity === "minor") head = V(ctx, "minor_hanzi", { wrong: esc(text), right: esc(r.corrected_zh) });
    else if (r.severity === "critical") head = V(ctx, "critical_order", { wrong: esc(text), right: esc(r.corrected_zh) });
    else head = V(ctx, "praise", { answer: r.corrected_zh });
    await replyHtml(ctx, `${head}\n\n${esc(r.comment)}\n\n<i>Правильно:</i> ${esc(r.corrected_zh)} <code>${esc(r.corrected_py)}</code>`);
  } else if (res.reason === "unparsed") {
    await replyHtml(ctx, V(ctx, "unparsed"));
    return;
  } else {
    await replyHtml(ctx, V(ctx, res.reason === "limit" ? "hw_limit" : "hw_graceful"));
    await endLesson(ctx, u);
    return;
  }

  if (i + 1 < c.homework.length) {
    setUser(u.tg_id, { step: `hw:${i + 1}` });
    await replyHtml(ctx, `Дальше (${i + 1}/${c.homework.length})?`, nextIkb(BTN.next));
  } else {
    await endLesson(ctx, u);
  }
}

// ---------- renderStep (перерисовка /today) ----------

async function renderStep(ctx: Context, u: UserRow): Promise<void> {
  const st = u.state;
  const step = u.step;
  switch (st) {
    case "ONBOARD_LEVEL": return showLevel(ctx);
    case "ONBOARD_GOAL": return showGoal(ctx);
    case "PLACEMENT": {
      const q = parseInt((step ?? "p:0:0").split(":")[1], 10);
      return placementQuestion(ctx, q);
    }
    case "ZERO_MODULE": return renderZero(ctx, u);
    case "WARMUP":
      if (step === "w0") return renderWarmup(ctx, u);
      if (step === "wd") return replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
      return showSrsQuestion(ctx, "WU", step ?? "");
    case "DIALOGUE": return renderDialogue(ctx, u);
    case "THEORY": return renderTheoryStep(ctx, u);
    case "PRACTICE": {
      if (step === "pd") return replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
      const i = parseInt((step ?? "pr:0").split(":")[1], 10);
      return renderPractice(ctx, u, i);
    }
    case "HOMEWORK": return renderHomework(ctx, u);
    case "SRS_FREE":
      if (step === "sd") { await replyHtml(ctx, V(ctx, "menu"), menu); return; }
      return showSrsQuestion(ctx, "SF", step ?? "");
    default: {
      // PROGRESS / null
      if (!u.level_start) return showLevel(ctx);
      const next = firstIncomplete(u.tg_id, u.goal ?? "self");
      if (next) {
        await replyHtml(ctx, V(ctx, "first_lesson"));
        startLesson(u.tg_id, next);
        return renderStep(ctx, getUser(u.tg_id)!);
      }
      return replyHtml(ctx, `${BOT_PROFILE.name}\n\n${V(ctx, "menu")}`, menu);
    }
  }
}

async function handleToday(ctx: Context): Promise<void> {
  const u = ensureUser(uid(ctx));
  if (!u.level_start) { setUser(u.tg_id, { state: "ONBOARD_LEVEL" }); return showLevel(ctx); }
  if (!u.goal) { setUser(u.tg_id, { state: "ONBOARD_GOAL" }); return showGoal(ctx); }
  await replyHtml(ctx, V(ctx, "today"));
  await renderStep(ctx, getUser(u.tg_id)!);
}

// ---------- обработчики ----------

bot.command("start", async (ctx) => {
  const u = ensureUser(uid(ctx));
  if (!u.level_start) { setUser(u.tg_id, { state: "ONBOARD_LEVEL" }); return showLevel(ctx); }
  if (!u.goal) { setUser(u.tg_id, { state: "ONBOARD_GOAL" }); return showGoal(ctx); }
  if (u.state && (LESSON_STATES.includes(u.state as never) || u.state === "SRS_FREE")) {
    return renderStep(ctx, u);
  }
  await replyHtml(ctx, `${BOT_PROFILE.name}\n\n${BOT_PROFILE.description}`, menu);
  await replyHtml(ctx, V(ctx, "menu"));
});
bot.command("today", handleToday);
bot.command("progress", handleProgress);
bot.command("errors", handleErrors);
bot.command("goal", async (ctx) => {
  await replyHtml(ctx, "Новая цель — порядок тем пересоберу:", goalIkb());
});
bot.command("help", async (ctx) => {
  await replyHtml(ctx, V(ctx, "help"), menu);
});

bot.on("callback_query:data", async (ctx) => {
  const data = ctx.callbackQuery.data ?? "";
  const [head, ...rest] = data.split(":");
  try {
    if (head === "n") {
      await onNext(ctx);
    } else if (head === "e") {
      await handleErrors(ctx);
    } else if (head === "g") {
      await onGoal(ctx, rest[0]);
    } else if (head === "l") {
      await onLevel(ctx, rest[0]);
    } else if (head === "t") {
      await onTone(ctx, rest[0]);
    } else if (head === "z") {
      // z:done — финиш ZERO_MODULE; z:i:score — старт/ретрай тона-тренажёра
      const u = ensureUser(uid(ctx));
      if (rest[0] === "done") {
        setUser(u.tg_id, { state: "ONBOARD_GOAL", step: null });
        await showGoal(ctx);
      } else {
        setUser(u.tg_id, { state: "ZERO_MODULE", step: `zq:${rest[0] ?? 0}:${rest[1] ?? 0}` });
        await renderZero(ctx, getUser(u.tg_id)!);
      }
    } else if (head === "a") {
      await onAnswer(ctx, rest);
    } else if (head === "bi") {
      await onBuilderToken(ctx, rest[0]);
    }
  } catch (e) {
    console.error("callback error:", e);
  } finally {
    await ctx.answerCallbackQuery().catch(() => {});
  }
});

async function onNext(ctx: Context): Promise<void> {
  const u = ensureUser(uid(ctx));
  const st = u.state;
  const step = u.step;
  if (st === "WARMUP" && (step === "wd" || step === "w0")) {
    setUser(u.tg_id, { state: "DIALOGUE", step: "d:0" });
    return renderDialogue(ctx, u);
  }
  if (st === "DIALOGUE") {
    setUser(u.tg_id, { state: "THEORY", step: "t:0" });
    return renderTheoryStep(ctx, getUser(u.tg_id)!);
  }
  if (st === "THEORY") {
    // «Идём дальше» здесь бывает на t:d (теория завершена) и на правиле без проверки
    if (step && step.startsWith("t:")) {
      const gidx = parseInt(step.slice(2), 10);
      const m = microById(u.micro_id!);
      if (!m) return;
      const g = m.grammar[gidx];
      if (g && GRAMMAR_EX[g.id]) return; // проверка правила на экране — «дальше» не место
      setUser(u.tg_id, { step: gidx + 1 < m.grammar.length ? `t:${gidx + 1}` : "t:v" });
      return renderTheoryStep(ctx, getUser(u.tg_id)!);
    }
    setUser(u.tg_id, { state: "PRACTICE", step: "pr:0" });
    await replyHtml(ctx, V(ctx, "practice"));
    return renderPractice(ctx, u, 0);
  }
  if (st === "PRACTICE" && step === "pd") {
    setUser(u.tg_id, { state: "HOMEWORK", step: "hw:0" });
    return renderHomework(ctx, u);
  }
  if (st === "SRS_FREE") {
    setUser(u.tg_id, { state: "PROGRESS", step: null });
    await replyHtml(ctx, V(ctx, "menu"), menu);
    return;
  }
  if (st === "PROGRESS" || !st) {
    const next = firstIncomplete(u.tg_id, u.goal ?? "self");
    if (next) {
      await replyHtml(ctx, V(ctx, "first_lesson"));
      startLesson(u.tg_id, next);
      return renderStep(ctx, getUser(u.tg_id)!);
    }
    return replyHtml(ctx, V(ctx, "all_done"), menu);
  }
}

async function onLevel(ctx: Context, level: string): Promise<void> {
  const u = ensureUser(uid(ctx));
  if (level === "zero") {
    setUser(u.tg_id, { level_start: "zero", state: "ZERO_MODULE", step: "z0" });
    return renderZero(ctx, getUser(u.tg_id)!);
  }
  if (level === "base") {
    setUser(u.tg_id, { level_start: "base", state: "PLACEMENT", step: "p:0:0" });
    await replyHtml(ctx, V(ctx, "placement"));
    return placementQuestion(ctx, 0);
  }
}

async function onGoal(ctx: Context, goal: string): Promise<void> {
  const u = ensureUser(uid(ctx));
  if (!GOALS.includes(goal as Goal)) return;
  const prevLesson = LESSON_STATES.includes(u.state as never);
  setUser(u.tg_id, { goal });
  await replyHtml(ctx, V(ctx, "goal_change", { goal: GOAL_LABEL[goal] ?? goal }));
  if (u.state === "ONBOARD_GOAL" || !u.state) {
    const next = firstIncomplete(u.tg_id, goal);
    if (next) {
      await replyHtml(ctx, V(ctx, "first_lesson"));
      startLesson(u.tg_id, next);
      return renderStep(ctx, getUser(u.tg_id)!);
    }
    return replyHtml(ctx, V(ctx, "all_done"), menu);
  }
  if (prevLesson) return renderStep(ctx, getUser(u.tg_id)!);
  return replyHtml(ctx, V(ctx, "menu"), menu);
}

async function onAnswer(ctx: Context, rest: string[]): Promise<void> {
  const [scope, item, optStr] = rest;
  const u = ensureUser(uid(ctx));
  const opt = parseInt(optStr, 10);
  const tg = u.tg_id;

  if (scope === "PL") {
    const q = parseInt(item, 10);
    const { correct, word } = placementOptions(q);
    const ok = opt === correct;
    const score = parseInt((u.step ?? "p:0:0").split(":")[2], 10) + (ok ? 1 : 0);
    await replyHtml(ctx, ok ? V(ctx, "praise", { answer: word[2] }) : V(ctx, "wrong", { right: word[2] }));
    if (q + 1 < PLACEMENT_WORDS.length) {
      setUser(tg, { step: `p:${q + 1}:${score}` });
      await placementQuestion(ctx, q + 1);
    } else {
      await placementDone(ctx, getUser(tg)!, score);
    }
    return;
  }

  // --- проверки внутри урока ---

  if (scope === "DQ") {
    // «кто говорит» после диалога
    const c = CONTENT[u.micro_id!];
    const goal = (GOALS.includes(u.goal as Goal) ? u.goal : "self") as Goal;
    const q = dialogueCheck(c.dialogue[goal]);
    if (!q) {
      setUser(tg, { step: "d:q" });
      return replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
    }
    const ok = opt === q.correct;
    await replyHtml(ctx, V(ctx, ok ? "dq_ok" : "dq_wrong", { speaker: q.speaker, zh: q.zh, py: q.py }));
    setUser(tg, { step: "d:q" });
    await replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
    return;
  }

  if (scope === "TG") {
    // проверка правила в теории
    const gidx = parseInt(item, 10);
    const m = microById(u.micro_id!);
    const g = m?.grammar[gidx];
    if (!m || !g) return;
    const ex = GRAMMAR_EX[g.id];
    const { correct } = grammarOptions(g.id);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "grammar", g.id, false, u.micro_id!);
    await replyHtml(ctx, ok ? V(ctx, "praise", { answer: ex?.correct ?? g.formula })
      : V(ctx, "wrong", { right: ex?.correct ?? g.formula }));
    if (gidx + 1 < m.grammar.length) {
      setUser(tg, { step: `t:${gidx + 1}` });
      await renderRule(ctx, getUser(tg)!, gidx + 1, false);
    } else {
      setUser(tg, { step: "t:v" });
      await renderTheoryWords(ctx, getUser(tg)!);
    }
    return;
  }

  if (scope === "TW") {
    // проверка слов урока
    const i = parseInt(item, 10);
    const m = microById(u.micro_id!);
    if (!m) return;
    const refs = wordQuizRefs(m);
    const ref = refs[i];
    if (!ref) {
      setUser(tg, { step: "t:d" });
      return theoryDone(ctx);
    }
    const w = WORD_INDEX["w" + ref];
    const { correct } = wordOptionsZh(ref);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "word", "w" + ref, false, u.micro_id!);
    await replyHtml(ctx, ok ? V(ctx, "praise", { answer: w[0] }) : V(ctx, "wrong", { right: w[0] }));
    if (i + 1 < refs.length) {
      setUser(tg, { step: `tw:${i + 1}` });
      await renderWordQuiz(ctx, getUser(tg)!, i + 1);
    } else {
      setUser(tg, { step: "t:d" });
      await theoryDone(ctx);
    }
    return;
  }

  if (scope !== "WU" && scope !== "SF") {
    // listening: a:<micro>:L<i>:<opt>
    const i = parseInt((item ?? "").slice(1), 10);
    const li = CONTENT[scope]?.listening[i];
    if (!li) return;
    const ok = opt === li.correct_index;
    if (!ok) srsAnswer(db, tg, "word", "w" + li.audio_zh, false, scope);
    await replyHtml(ctx, ok ? V(ctx, "praise", { answer: li.options_ru[opt] }) : V(ctx, "wrong", { right: li.options_ru[li.correct_index] }));
    if (i + 1 <= 2) {
      setUser(tg, { step: `pr:${i + 1}` });
      await renderPractice(ctx, getUser(tg)!, i + 1);
    } else {
      setUser(tg, { step: "pr:3" });
      await renderPractice(ctx, getUser(tg)!, 3);
    }
    return;
  }

  const { idx, score, refs } = parseStepRefs(u.step ?? "");
  const ref = refs[idx];
  if (!ref) return;
  const kind = kindOf(ref);
  const { opts, correct } = kind === "word" ? wordOptions(ref) : grammarOptions(ref);
  const ok = opt === correct;
  const micro = scope === "WU" ? (u.micro_id ?? "WU") : "SF";
  srsAnswer(db, tg, kind, ref, ok, micro);
  const rightText = kind === "word" ? WORD_INDEX[ref][2] : GRAMMAR_EX[ref]?.correct ?? "";
  await replyHtml(ctx, ok ? V(ctx, "praise", { answer: opts[correct] }) : V(ctx, "wrong", { right: rightText }));

  const total = refs.length;
  const nscore = score + (ok ? 1 : 0);
  if (idx + 1 < total) {
    const ns = `${scope === "WU" ? "w" : "sf"}:${idx + 1}:${nscore}|${refs.join(",")}`;
    setUser(tg, { step: ns });
    await showSrsQuestion(ctx, scope, ns);
    return;
  }
  await replyHtml(ctx, V(ctx, "srs_done", { correct: nscore, total }));
  if (scope === "WU") {
    setUser(tg, { step: "wd" });
    await replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
  } else {
    setUser(tg, { state: "PROGRESS", step: "sd" });
    await replyHtml(ctx, V(ctx, "menu"), menu);
  }
}

async function onBuilderToken(ctx: Context, kStr: string): Promise<void> {
  const u = ensureUser(uid(ctx));
  const i = parseInt((u.step ?? "pr:3").split(":")[1], 10);
  if (i < 3) return;
  const bi = CONTENT[u.micro_id!].builder[i - 3];
  const key = `${u.tg_id}|${u.micro_id}|${i}`;
  const arr = picks.get(key) ?? [];
  const k = parseInt(kStr, 10);
  if (arr.length >= bi.answer.length || k < 0 || k >= bi.tokens.length) return;
  arr.push(k);
  picks.set(key, arr);
  if (arr.length < bi.answer.length) {
    await replyHtml(ctx, `Выбрано ${arr.length}/${bi.answer.length}.`);
    return;
  }
  picks.delete(key);
  const seq = arr.map((x) => bi.tokens[x]);
  const ok = seq.every((t, x) => t === bi.answer[x]);
  const right = bi.answer.join("");
  if (ok) {
    await replyHtml(ctx, V(ctx, "praise", { answer: right }));
  } else {
    srsAnswer(db, u.tg_id, "grammar", bi.g, false, u.micro_id!);
    await replyHtml(ctx, V(ctx, "wrong", { right }));
  }
  if (i + 1 <= 5) {
    setUser(u.tg_id, { step: `pr:${i + 1}` });
    await renderPractice(ctx, getUser(u.tg_id)!, i + 1);
  } else {
    setUser(u.tg_id, { step: "pd" });
    await replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
  }
}

bot.on("message:text", async (ctx) => {
  const u = ensureUser(uid(ctx));
  const text = (ctx.message.text ?? "").trim();
  try {
    if (text === BTN.today) return await handleToday(ctx);
    if (text === BTN.progress) return await handleProgress(ctx);
    if (text === BTN.errors) return await handleErrors(ctx);
    if (u.state === "HOMEWORK") return await handleHomeworkSubmit(ctx, u, text);
    // свободный текст вне домашки — подсказка
    await replyHtml(ctx, V(ctx, "hint"), menu);
  } catch (e) {
    console.error("text error:", e);
  }
});

bot.catch((err) => {
  console.error("bot error:", err.error);
});

bot.start({
  onStart: (inst) => {
    console.log(`${BOT_PROFILE.name} запущен как @${inst.username}`);
  },
});
