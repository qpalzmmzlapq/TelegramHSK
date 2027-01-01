// src/bot.ts — Вика: Telegram-бот HSK 1 (3.0), flow v5+v6.
// FSM: ONBOARD_FREE→(ADAPTIVE_TEST|ZERO_SOFT)→WARMUP→TEXT(staged)→WORDS→NOTES(noticing+builder+si)
//      →DRILL(interleaving+transform)→SELF(ролевая 2 хода)→SUMMARY.
import "dotenv/config";
import { Bot, Context, InlineKeyboard, Keyboard } from "grammy";
import { db, logEvent, nowIso, todayIso } from "./db.js";
import { dueItems, answer as srsAnswer, addError, addBonus, kindOf, getItem, seedAssumed, nextDue, isArchived } from "./srs.js";
import { esc, hash, rotate, pickN } from "./ui.js";
import { sendAudio, keyOfDialogue, keyOf, keyOfVoice } from "./audio.js";
import { wordFull, wordOptions, wordOptionsZh, grammarOptions, wordTasks, bonusWord, bonusWordOptions } from "./options.js";
import { checkSelf } from "./selfcheck.js";
import { BOT_PROFILE, BTN, vika } from "./data/bot/copy.js";
import { packFor, type GoalPack } from "./data/bot/goal_packs.js";
import { microById, WORD_INDEX, GRAMMAR_INDEX, selfKnown, POS_MAP, type W } from "./data/bot/curriculum.js";
import { TONE_PY, TONE_ZH } from "./data/bot/lessons_content.js";
import { lessonV5, tokenizeZh, GOALS, GOAL_ROLE, GOAL_FRAME, type LessonV5, type Goal, type GoalContent, type RoleTurn } from "./content.js";
import {
  ensureUser, getUser, setUser, transition, markCompleted, uncompleteMicro, startLesson, progressStats,
  GOAL_LABEL, LESSON_STATES, LEGACY_LESSON_STATES, updateStreak, microOfRef, completedMicros,
  firstIncomplete, type UserRow,
} from "./fsm.js";
import { lessonOrder } from "./order.js";
import { modeOf, setMode, fastFail, seedFastLesson } from "./fastmode.js";
import {
  parseProfile, heuristicProfile, fallbackProfile, composeTest, composeTestDeterministic, initTestState, currentTestItem,
  answerTest, provenMicros, buildPlan, fallbackPlan, setPlan, getPlan, nextPlannedLesson, planSummaryText,
  planTopicsRu, parsePlanRequest, applyPlanRequest, TEST_LEN, type Profile, type TestState, type PlanData,
} from "./onboarding.js";
import { shouldRemind, findRemedialRef as findRemedialRefDb } from "./retention.js";

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) { console.error("BOT_TOKEN не задан в .env"); process.exit(1); }
const AI_SELF_ON = process.env.AI_SELF === "1";

const bot = new Bot(BOT_TOKEN);
const uid = (ctx: Context) => ctx.from!.id;
const mid = (ctx: Context) => ctx.message?.message_id ?? ctx.callbackQuery?.message?.message_id ?? 0;
const menu = new Keyboard().text(BTN.today).text(BTN.progress).text(BTN.errors);

// ---------- per-user очередь + троттлинг ----------
const queues = new Map<number, Promise<void>>();
function enqueue(tg: number, fn: () => Promise<void>): Promise<void> {
  const prev = queues.get(tg) ?? Promise.resolve();
  const run = prev.then(fn, fn).catch((e) => console.error("queue error:", e));
  queues.set(tg, run);
  run.finally(() => { if (queues.get(tg) === run) queues.delete(tg); });
  return run;
}
const sendTimes: number[] = [];
async function throttle(): Promise<void> {
  while (true) {
    const now = Date.now();
    while (sendTimes.length && now - sendTimes[0] > 1000) sendTimes.shift();
    if (sendTimes.length < 20) { sendTimes.push(now); return; }
    await new Promise((r) => setTimeout(r, 60));
  }
}
const replyHtml = async (ctx: Context, text: string, markup?: Keyboard | InlineKeyboard): Promise<void> => {
  await throttle();
  await ctx.reply(text, { parse_mode: "HTML", reply_markup: markup as never });
};

// ---------- версии кнопок ----------
const cb = (u: UserRow, data: string): string => `${data}#${u.state_version ?? 0}`;
function parseCb(data: string): { payload: string; ver: number | null } {
  const i = data.lastIndexOf("#");
  if (i < 0) return { payload: data, ver: null };
  const v = parseInt(data.slice(i + 1), 10);
  if (Number.isNaN(v)) return { payload: data, ver: null };
  return { payload: data.slice(0, i), ver: v };
}
const optionsKb = (u: UserRow, options: string[], make: (i: number) => string): InlineKeyboard => {
  const k = new InlineKeyboard();
  options.forEach((o, i) => k.text(o, cb(u, make(i))).row());
  return k;
};
const btnKb = (u: UserRow, rows: [string, string][]): InlineKeyboard => {
  const k = new InlineKeyboard();
  for (const [label, code] of rows) k.text(label, cb(u, code)).row();
  return k;
};
const rowKb = (u: UserRow, rows: [string, string][]): InlineKeyboard => {
  const k = new InlineKeyboard();
  for (const [label, code] of rows) k.text(label, cb(u, code));
  return k;
};
const V = (ctx: Context, key: string, vars: Record<string, string | number> = {}) => vika(key, vars, uid(ctx), mid(ctx));

// ---------- аудио-уборка ----------
const audioByUser = new Map<number, { step: string; items: { chatId: number; msgId: number }[] }>();
async function cleanupAudios(ctx: Context, tg: number, currentStep: string): Promise<void> {
  const cur = audioByUser.get(tg);
  if (!cur || cur.step === currentStep) return;
  for (const it of cur.items) await ctx.api.deleteMessage(it.chatId, it.msgId).catch(() => {});
  audioByUser.delete(tg);
}
async function trackAudio(ctx: Context, tg: number, step: string, res: { ok: boolean; msg?: { message_id: number; chat: { id: number } } }): Promise<void> {
  if (!res.msg) return;
  let cur = audioByUser.get(tg);
  if (cur && cur.step !== step) { await cleanupAudios(ctx, tg, step); cur = undefined; }
  if (!cur) { cur = { step, items: [] }; audioByUser.set(tg, cur); }
  cur.items.push({ chatId: res.msg.chat.id, msgId: res.msg.message_id });
}
const stepKey = (u: UserRow): string => `${u.state ?? ""}:${u.step ?? ""}`;
// Текст диалога с переводом (s2) — удаляем при переходе к вопросу (dq) и на переотрисовке
const dlgTextByUser = new Map<number, { chatId: number; msgId: number }>();
async function removeDlgText(ctx: Context, tg: number): Promise<void> {
  const old = dlgTextByUser.get(tg);
  if (old) { await ctx.api.deleteMessage(old.chatId, old.msgId).catch(() => {}); dlgTextByUser.delete(tg); }
}
const editQ = async (ctx: Context, text: string, markup?: InlineKeyboard): Promise<void> => {
  try { await ctx.editMessageText(text, { parse_mode: "HTML", reply_markup: markup }); }
  catch (e) {
    const desc = (e as { description?: string })?.description ?? String(e);
    if (/message is not modified/i.test(desc)) return;
    await replyHtml(ctx, text, markup).catch(() => {});
  }
};

// ---------- builder picks в БД ----------
interface Picks { key: string; tokens: number[] }
function getPicks(u: UserRow): Picks {
  try { const p = JSON.parse(u.picks || "{}"); if (typeof p?.key === "string" && Array.isArray(p.tokens)) return p as Picks; } catch { /* ignore */ }
  return { key: "", tokens: [] };
}
const savePicks = (tg: number, p: Picks) => setUser(tg, { picks: JSON.stringify(p) });
const clearPicks = (tg: number) => setUser(tg, { picks: "{}" });
const displayTokens = (answer: string[], seed: string) => pickN(answer, answer.length, seed);
function builderKb(u: UserRow, tokens: string[], used: number[]): InlineKeyboard {
  const k = new InlineKeyboard();
  tokens.forEach((t, i) => {
    if (used.includes(i)) return;
    k.text(t, cb(u, `bi:${i}`));
    if (i % 3 === 2 || i === tokens.length - 1) k.row();
  });
  k.text("↩️ Заново", cb(u, "br"));
  return k;
}

// ---------- утилиты ----------
const goalOf = (u: UserRow): Goal => (GOALS.includes(u.goal as Goal) ? u.goal : "self") as Goal;
function boldWords(zh: string, words: W[]): string {
  let out = esc(zh);
  for (const w of [...new Set(words.map((x) => x[0]))].sort((a, b) => b.length - a.length)) out = out.split(esc(w)).join(`<b>${esc(w)}</b>`);
  return out;
}
function dialogueHtml(gc: GoalContent, words: W[], withRu = true): string {
  return gc.dialogue.map((l) =>
    `<b>${l.speaker}:</b> ${boldWords(l.zh, words)}\n<code>${esc(l.py)}</code>${withRu ? "\n" + esc(l.ru) : ""}`,
  ).join("\n\n");
}
function dialogueCaption(gc: GoalContent, full: boolean): string {
  if (!full) return "🎧 Диалог целиком";
  return gc.dialogue.map((l) => `${l.speaker}: ${l.zh} (${l.py})`).join("\n").slice(0, 1000);
}
const shortWhy = (explain: string): string => explain.split(/[.!?。！？]/)[0].trim() + ".";
function getProfile(u: UserRow): Profile | null {
  try { if (u.profile_json) return JSON.parse(u.profile_json) as Profile; } catch { /* ignore */ }
  return null;
}

// ---------- ZERO/тоны ----------
function zeroSeq(tg: number): number[] {
  return rotate([0, 1, 2, 3, hash(String(tg) + "e") % 4], hash(String(tg) + "s") % 5);
}
function toneKb(u: UserRow, withRepeat = true): InlineKeyboard {
  const labels = ["1-й тон (mā)", "2-й тон (má)", "3-й тон (mǎ)", "4-й тон (mà)"];
  const k = new InlineKeyboard();
  k.text(labels[0], cb(u, "t:0")).text(labels[1], cb(u, "t:1")).row();
  k.text(labels[2], cb(u, "t:2")).text(labels[3], cb(u, "t:3")).row();
  if (withRepeat) k.text(BTN.again, cb(u, "au:tone")).row();
  return k;
}
function parseToneStep(step: string): { prefix: "zq" | "tq"; i: number; score: number; tryN: number; fail: number } {
  const p = step.split(":");
  return { prefix: p[0] === "tq" ? "tq" : "zq", i: parseInt(p[1] ?? "0", 10), score: parseInt(p[2] ?? "0", 10), tryN: parseInt(p[3] ?? "0", 10), fail: parseInt(p[4] ?? "0", 10) };
}
async function renderZeroSoft(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  if ((u.step ?? "card") === "card") {
    await replyHtml(ctx, V(ctx, "tone_soft"));
    const k = new InlineKeyboard();
    for (let i = 0; i < TONE_ZH.length; i++) k.text(`🔊 ${TONE_ZH[i]} ${TONE_PY[i]}`, cb(u, `au:soft:${i}`));
    k.row().text("Дальше →", cb(u, "q:ZS:1"));
    await replyHtml(ctx, "Нажми на каждый тон, потом «Дальше»:", k);
    return;
  }
  // один лёгкий вопрос без провалов: аудио + кнопки в одном сообщении
  const seq = zeroSeq(u.tg_id);
  const k = toneKb(u, true);
  const res = await sendAudio(ctx, TONE_ZH[seq[0]], {
    fallbackText: `🔊 Слог «ма», вариант ${seq[0] + 1}`,
    caption: `🎧 ${V(ctx, "tone_question")}`,
    replyMarkup: k,
  });
  await trackAudio(ctx, u.tg_id, stepKey(u), res);
}
async function showPlanAndStart(ctx: Context, u: UserRow, plan: PlanData, source: string): Promise<void> {
  const key = source === "fallback" ? "plan_fallback" : "plan_ready";
  const nu = transition(u.tg_id, { state: "PROGRESS", step: null, micro_id: null });
  const topics = planTopicsRu(plan).join("\n");
  const text = V(ctx, key, { topics, rationale: esc(plan.rationale) });
  await replyHtml(ctx, text, btnKb(nu, [[V(ctx, "new_lesson_btn"), "n:next"]]));
}

// ---------- онбординг ----------
async function showStart(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx)) ?? ensureUser(uid(ctx));
  await replyHtml(ctx, V(ctx, "start"), rowKb(u, [[V(ctx, "onboard_fallback_btn"), "ob:fb"]]));
}
async function showFallbackGoal(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx))!;
  const k = new InlineKeyboard();
  k.text("✈️ Туризм", cb(u, "g:travel")).text("💼 Работа", cb(u, "g:work")).row();
  k.text("📚 Учёба", cb(u, "g:study")).text("🌱 Для себя", cb(u, "g:self")).row();
  await replyHtml(ctx, V(ctx, "goal"), k);
}
async function showFallbackLevel(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx))!;
  await replyHtml(ctx, V(ctx, "level"), rowKb(u, [["🐣 С нуля", "l:0"], ["💪 Знаю базу", "l:1"], ["🔥 Уверенная база", "l:2"]]));
}

async function handleFreeText(ctx: Context, u: UserRow, text: string): Promise<void> {
  const tg = u.tg_id;
  await replyHtml(ctx, V(ctx, "analyzing"));
  let profile = await parseProfile(tg, text);
  let source = "ai";
  if (!profile) {
    profile = heuristicProfile(text);
    source = "heuristic";
  }
  if (!profile) {
    logEvent(tg, "onboarding_path:fallback");
    await replyHtml(ctx, V(ctx, "analyze_fail"));
    transition(tg, { state: "ONBOARD_GOAL", step: null });
    return showFallbackGoal(ctx);
  }
  setUser(tg, { profile_json: JSON.stringify(profile), goal: profile.goal_domain, level_start: profile.claimed_level === 0 ? "zero" : "base" });
  logEvent(tg, `onboarding_path:${source}_${profile.claimed_level}`);
  if (profile.claimed_level === 0) {
    const plan = await buildPlan(tg, profile, new Set(completedMicros(tg)));
    setPlan(tg, plan);
    const nu = transition(tg, { state: "ZERO_SOFT", step: "card", micro_id: null });
    await replyHtml(ctx, `Поняла: старт с нуля, цель — ${GOAL_LABEL[goalOf(nu)] ?? profile.goal_domain}. Без теста: минутка тонов — и сразу план.`);
    return renderZeroSoft(ctx, nu);
  }
  const items = await composeTest(tg, profile);
  const st = initTestState(items, profile);
  await saveTestState(tg, st);
  const nu = transition(tg, { state: "ADAPTIVE_TEST", step: "at" });
  const topics = profile.situations.slice(0, 2).join(", ");
  await replyHtml(ctx, `Поняла: ${profile.motivation || profile.goal_domain}. Соберу короткий адаптивный тест (${Math.min(TEST_LEN, items.length)} заданий на понимание)${topics ? ` по твоим ситуациям: ${topics}` : ""} — без «переведи слово».`);
  return renderTestQuestion(ctx, nu);
}
async function saveTestState(tg: number, st: TestState): Promise<void> {
  setUser(tg, { placement_json: JSON.stringify(st) });
}
function loadTestState(u: UserRow): TestState | null {
  try { return u.placement_json ? JSON.parse(u.placement_json) as TestState : null; } catch { return null; }
}

async function renderTestQuestion(ctx: Context, u: UserRow): Promise<void> {
  const st = loadTestState(u);
  if (!st) return;
  const item = currentTestItem(st);
  if (!item) return finishAdaptiveTest(ctx, u, st);
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const total = Math.min(TEST_LEN, st.items.length);
  const opts = item.options.slice(0, 4);
  const text = `${V(ctx, "adaptive_q", { n: st.used.length + 1, total, q: esc(item.question_ru) })}\n\n<b>${esc(item.stimulus_zh)}</b>`;
  await replyHtml(ctx, text, optionsKb(u, opts, (o) => `a:AT:${o}`));
}

async function onAdaptiveAnswer(ctx: Context, opt: number): Promise<void> {
  const u = getUser(uid(ctx))!;
  if (u.state !== "ADAPTIVE_TEST") return;
  const st = loadTestState(u);
  if (!st) return;
  const item = currentTestItem(st);
  if (!item) return;
  const correct = opt === item.correct_index;
  const answer = item.options[item.correct_index];
  const fb = correct
    ? V(ctx, "adaptive_ok", { why: esc(item.explanation_ru) })
    : V(ctx, "adaptive_wrong", { answer: esc(answer), why: esc(item.explanation_ru) });
  const ns = answerTest(st, item, opt);
  await saveTestState(u.tg_id, ns);
  await editQ(ctx, fb);
  if (ns.done) return finishAdaptiveTest(ctx, getUser(u.tg_id)!, ns);
  const nu = transition(u.tg_id, { step: "at" });
  return renderTestQuestion(ctx, nu);
}

async function finishAdaptiveTest(ctx: Context, u: UserRow, st: TestState): Promise<void> {
  const tg = u.tg_id;
  const proven = provenMicros(st);
  // v8: placement НЕ режет темы и не помечает completed — proven-уроки идут
  // fast-режимом (~3 мин) по полному плану; их слова → SRS assumed (проверка
  // с 2-го урока). Unproven — full.
  if (proven.length) seedAssumed(db, tg, proven);
  setUser(tg, { assumed_ready: proven.length ? 0 : 1 });
  const profile = getProfile(u) ?? fallbackProfile(u.goal ?? "self", 1, "");
  const completed = new Set(completedMicros(tg));
  const plan = await buildPlan(tg, profile, completed, "", new Set(proven));
  setPlan(tg, plan);
  logEvent(tg, `onboarding_path:test_${st.score}_${st.answers.length}_plan_${plan.source}_fast_${proven.length}`);
  await replyHtml(ctx, `Тест готов: ${st.score}/${st.answers.length}.`);
  return showPlanAndStart(ctx, getUser(tg)!, plan, plan.source);
}

async function onFallbackLevel(ctx: Context, lvl: string): Promise<void> {
  const u = getUser(uid(ctx))!;
  const tg = u.tg_id;
  const lv = lvl === "zero" ? 0 : lvl === "base" ? 1 : parseInt(lvl, 10);
  const claimed: 0 | 1 | 2 = lv === 0 ? 0 : lv === 2 ? 2 : 1;
  const goal = ["travel", "work", "study", "self"].includes(u.goal ?? "") ? u.goal! : "self";
  const profile = fallbackProfile(goal, claimed, "выбрано кнопками");
  setUser(tg, { profile_json: JSON.stringify(profile), level_start: claimed === 0 ? "zero" : "base" });
  logEvent(tg, `onboarding_path:fallback_${claimed}`);
  if (claimed === 0) {
    const plan = fallbackPlan(goal, new Set(completedMicros(tg)), profile);
    setPlan(tg, plan);
    const nu = transition(tg, { state: "ZERO_SOFT", step: "card", micro_id: null });
    await replyHtml(ctx, `С нуля — отлично. Цель: ${GOAL_LABEL[goal] ?? goal}. Минутка тонов — и сразу план.`);
    return renderZeroSoft(ctx, nu);
  }
  const items = composeTestDeterministic(profile);
  const st = initTestState(items, profile);
  await saveTestState(tg, st);
  const nu = transition(tg, { state: "ADAPTIVE_TEST", step: "at" });
  await replyHtml(ctx, `Проверим базу коротким тестом (${Math.min(TEST_LEN, items.length)} заданий на понимание).`);
  return renderTestQuestion(ctx, nu);
}

// ---------- WARMUP ----------
interface WarmupPlan { step: string; kind?: "word" | "grammar" | "tone"; ref?: string; assumed?: boolean }
function pickWarmup(u: UserRow): WarmupPlan | null {
  const tg = u.tg_id;
  const dueAll = dueItems(db, tg, 0);
  const ready = (u.assumed_ready ?? 1) === 1;
  const due = dueAll.filter((it) => ready || it.source !== "assumed");
  if (due.length) {
    // приоритет обычным (не assumed), чтобы не валить на первом уроке
    const it = due.find((x) => x.source !== "assumed") ?? due[0];
    return { step: `q:${kindOf(it.ref_id) === "grammar" ? "g" : "w"}:${it.ref_id}`, kind: kindOf(it.ref_id), ref: it.ref_id, assumed: it.source === "assumed" };
  }
  // P2: предыдущий урок в плане
  const plan = getPlan(tg)?.order ?? lessonOrder();
  const idx = plan.indexOf(u.micro_id ?? "");
  if (idx > 0) {
    const prev = microById(plan[idx - 1]);
    if (prev) {
      if (prev.grammar[0] && (u.assumed_ready ?? 1) === 1) return { step: `q:g:${prev.grammar[0].id}`, kind: "grammar", ref: prev.grammar[0].id };
      const w = prev.words[0];
      if (w) return { step: `q:w:w${w[0]}`, kind: "word", ref: "w" + w[0] };
    }
  }
  // P3: первый урок — лёгкий preview-вопрос на тон без жёсткого провала
  return { step: "q:tone:0", kind: "tone", assumed: false };
}

async function renderWarmup(ctx: Context, u: UserRow): Promise<void> {
  if ((u.step ?? "wu") === "wu") {
    await cleanupAudios(ctx, u.tg_id, stepKey(u));
    const w = pickWarmup(u);
    const v = lessonV5(u.micro_id!);
    const gc = v.text;
    const intro = V(ctx, "warmup", { situation: esc(gc.situation), can_do: esc(v.title_ru) }) + `\n<i>${GOAL_FRAME[goalOf(u)]}</i>`;
    if (!w) {
      await replyHtml(ctx, `${intro}\n${V(ctx, "warmup_none")}`);
      return goText(ctx, u);
    }
    u = transition(u.tg_id, { step: w.step });
    if (w.kind === "tone") {
      await replyHtml(ctx, `${intro}\n${V(ctx, "tone_question")}`);
      const k = new InlineKeyboard();
      ["1-й (mā)", "2-й (má)", "3-й (mǎ)", "4-й (mà)"].forEach((lbl, i) => k.text(lbl, cb(u, `a:WU:${i}`)));
      const res = await sendAudio(ctx, TONE_ZH[zeroSeq(u.tg_id)[0]], { fallbackText: "🔊 Слог «ма»", caption: "🎧 Какой тон?", replyMarkup: k });
      await trackAudio(ctx, u.tg_id, stepKey(u), res);
      return;
    }
    if (w.kind === "word") {
      const ref = w.ref!;
      const zh = ref.slice(1);
      const word = WORD_INDEX[ref];
      if (!word) return goText(ctx, u);
      const item = getItem(db, u.tg_id, "word", ref);
      const prod = (item?.interval_days ?? 0) >= 4;
      const inner = prod ? V(ctx, "q_word_zh", { ru: esc(word[2]) }) : V(ctx, "q_word", { zh: esc(word[0]), py: esc(word[1]) });
      const qtext = w.assumed ? V(ctx, "warmup_assumed", { q: inner }) : inner;
      await replyHtml(ctx, `${intro}\n\n${qtext}`, optionsKb(u, prod ? wordOptionsZh(zh).opts : wordOptions(ref).opts, (o) => `a:WU:${o}`));
      return;
    }
    // grammar
    const ref = w.ref!;
    const item = getItem(db, u.tg_id, "grammar", ref);
    const prod = (item?.interval_days ?? 0) >= 4;
    if (prod) {
      const micro = microOfRef(ref);
      const lv = micro && lessonV5(micro);
      if (lv) {
        clearPicks(u.tg_id);
        const nu = transition(u.tg_id, { step: `gb:${ref}` });
        await replyHtml(ctx, `${intro}\n\n${w.assumed ? V(ctx, "warmup_assumed", { q: `«${esc(lv.title_ru)}»` }) : ""}`);
        return renderBuilderMessage(ctx, nu, `🧩 ${V(ctx, "q_builder", { ru: esc(lv.title_ru) })}`, lv.builder.answer, `wu:${ref}`);
      }
    }
    const inner = V(ctx, "q_grammar");
    const qtext = w.assumed ? V(ctx, "warmup_assumed", { q: inner }) : inner;
    const g = GRAMMAR_INDEX[ref];
    await replyHtml(ctx, `${intro}\n\n${qtext}`, optionsKb(u, grammarOptions(ref).opts, (o) => `a:WU:${o}`));
    void g;
  } else if ((u.step ?? "").startsWith("gb:")) {
    const ref = (u.step ?? "gb:").split(":")[1];
    const micro = microOfRef(ref);
    const lv = micro && lessonV5(micro);
    if (!lv) return goText(ctx, u);
    return renderBuilderMessage(ctx, u, `🧩 ${V(ctx, "q_builder", { ru: esc(lv.title_ru) })}`, lv.builder.answer, `wu:${ref}`);
  } else if ((u.step ?? "").startsWith("q:tone")) {
    return;
  }
}

async function onWarmupAnswer(ctx: Context, opt: number): Promise<void> {
  const u = getUser(uid(ctx))!;
  if (u.state !== "WARMUP") return;
  const tg = u.tg_id;
  const st = u.step ?? "";
  if (st.startsWith("q:tone")) {
    const seq = zeroSeq(tg);
    const nu = transition(tg, { step: "done" });
    await replyHtml(ctx, V(ctx, "tone_any_ok", { tone: seq[0] + 1 }), btnKb(nu, [["К диалогу →", "q:WT"]]));
    return;
  }
  const [, k, ref] = st.split(":");
  const kind = k === "g" ? "grammar" : "word";
  const item = getItem(db, tg, kind, ref);
  const prod = (item?.interval_days ?? 0) >= 4;
  let ok = false, full = "", why = "";
  if (kind === "word") {
    const w = WORD_INDEX[ref];
    const o = prod ? wordOptionsZh(ref.slice(1)) : wordOptions(ref);
    ok = opt === o.correct;
    full = wordFull(w);
    why = `слово урока ${ref.slice(1)}`;
  } else {
    const o = grammarOptions(ref);
    ok = opt === o.correct;
    full = o.opts[o.correct] ?? ref;
    const micro = microOfRef(ref);
    const lv = micro && lessonV5(micro);
    why = lv ? shortWhy(lv.grammar.explain) : "правило урока";
  }
  srsAnswer(db, tg, kind, ref, ok, microOfRef(ref) ?? u.micro_id ?? "");
  if (!ok && item?.source === "assumed") {
    // assumed (fast/placement): урок вернётся в план — и уже полным режимом.
    const micro = microOfRef(ref);
    if (micro) { uncompleteMicro(tg, micro); setMode(tg, micro, "full"); }
  }
  const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(full), why: esc(why) })
    + (!ok && item?.source === "assumed" ? "\n<i>Это было из входного теста — урок вернётся в план.</i>" : "");
  const nu = transition(tg, { step: "done" });
  await replyHtml(ctx, fb, btnKb(nu, [["К диалогу →", "q:WT"]]));
}

// ---------- TEXT (staged listening) ----------
async function goText(ctx: Context, u: UserRow): Promise<void> {
  const nu = transition(u.tg_id, { state: "TEXT", step: "s1" });
  return renderTextStep(ctx, nu);
}
async function sendDlgAudio(ctx: Context, u: UserRow, v: LessonV5, gc: GoalContent, full: boolean, markup?: InlineKeyboard): Promise<void> {
  const key = keyOfDialogue(v.id);
  const res = await sendAudio(ctx, "", { key, caption: dialogueCaption(gc, full), replyMarkup: markup, fallbackText: "🔊 Аудио диалога недоступно (файл не найден)." });
  await trackAudio(ctx, u.tg_id, stepKey(u), res);
}
async function renderTextStep(ctx: Context, u: UserRow): Promise<void> {
  const v = lessonV5(u.micro_id!);
  const m = microById(u.micro_id!)!;
  const gc = v.text;
  const st = u.step ?? "s1";
  if (st === "s1") {
    await cleanupAudios(ctx, u.tg_id, stepKey(u));
    dlgTextByUser.delete(u.tg_id);
    const kb = new InlineKeyboard();
    kb.text(BTN.listened, cb(u, "q:TXT:listen")).row();
    kb.text(BTN.again, cb(u, "au:dlg")).text(BTN.show_text, cb(u, "q:TXT:esc"));
    await replyHtml(ctx, `${V(ctx, "text_situation", { situation: esc(gc.situation) })}\n\n${V(ctx, "text_listen")}`);
    await sendDlgAudio(ctx, u, v, gc, false, kb);
    return;
  }
  if (st === "s1q") {
    await cleanupAudios(ctx, u.tg_id, stepKey(u));
    const s1 = gc.stage1;
    const kb = optionsKb(u, s1.options, (o) => `a:TC:${o}`);
    kb.row().text(BTN.again, cb(u, "au:dlg")).text(BTN.show_text, cb(u, "q:TXT:esc"));
    await replyHtml(ctx, V(ctx, "text_stage1", { q: esc(s1.q_ru) }), kb);
    return;
  }
  if (st === "gq") {
    await cleanupAudios(ctx, u.tg_id, stepKey(u));
    await replyHtml(ctx, V(ctx, "gist_q", { q: esc(gc.gist.q_ru) }), optionsKb(u, gc.gist.options_ru, (o) => `a:TG:${o}`));
    return;
  }
  if (st === "s2") {
    await cleanupAudios(ctx, u.tg_id, stepKey(u));
    await removeDlgText(ctx, u.tg_id);
    const kb = rowKb(u, [[BTN.again, "au:dlg"], [V(ctx, "text_to_detail"), "q:TXT:detail"]]);
    let text = `${V(ctx, "text_situation", { situation: esc(gc.situation) })}\n\n${V(ctx, "text_stage2")}\n\n${dialogueHtml(gc, m.words)}`;
    if (gc.tip_ru) text += `\n\n${V(ctx, "advice", { tip: esc(gc.tip_ru) })}`;
    await throttle();
    const msg = await ctx.reply(text, { parse_mode: "HTML", reply_markup: kb as never });
    dlgTextByUser.set(u.tg_id, { chatId: msg.chat.id, msgId: msg.message_id });
    await sendDlgAudio(ctx, u, v, gc, true);
    return;
  }
  if (st === "dq") {
    await cleanupAudios(ctx, u.tg_id, stepKey(u));
    await removeDlgText(ctx, u.tg_id);
    const q = gc.comprehension[0];
    await replyHtml(
      ctx,
      `${V(ctx, "text_no_ru")}\n\n${dialogueHtml(gc, m.words, false)}\n\n${V(ctx, "detail_q", { q: esc(q.q_ru) })}`,
      optionsKb(u, q.options_ru, (o) => `a:TD:${o}`),
    );
  }
}

// ---------- WORDS ----------
async function renderWords(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV5(u.micro_id!);
  const list = v.words.map((w) => `<b>${esc(w.zh)}</b>  <code>${esc(w.py)}</code> — ${esc(w.ru)}${POS_MAP[w.zh] ? ` <i>(${esc(POS_MAP[w.zh])})</i>` : ""}\n<i>В диалоге: ${esc(w.anchor)}</i>`).join("\n\n");
  const kb = new InlineKeyboard();
  v.words.forEach((w, i) => {
    kb.text(`🔊 ${w.zh}`, cb(u, `au:w:${i}`)).text(`🧩 ${w.zh}`, cb(u, `co:${i}`));
    if (i % 2 === 1 || i === v.words.length - 1) kb.row();
  });
  kb.text("Проверим →", cb(u, "q:WM:0"));
  await replyHtml(ctx, `${V(ctx, "words_intro")}\n\n${list || "Новых слов нет — повторяем изученные."}`, kb);
}
async function renderWordTask(ctx: Context, u: UserRow, i: number): Promise<void> {
  const m = microById(u.micro_id!)!;
  const tasks = wordTasks(m.id, m);
  const t = tasks[i];
  if (!t) {
    const nu = transition(u.tg_id, { state: "NOTES", step: "n" });
    return renderNotes(ctx, nu);
  }
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const kb = optionsKb(u, t.options, (o) => `a:W:${i}:${o}`);
  if (t.format === "audio_zh" && t.audioText) {
    const res = await sendAudio(ctx, t.audioText, { fallbackText: `🔊 ${t.audioText}`, caption: "🎧 Слушай" });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    kb.row().text(BTN.again, cb(u, `au:wt:${i}`));
  }
  await replyHtml(ctx, `${t.prompt_ru} <i>(${i + 1}/${tasks.length})</i>`, kb);
}

// ---------- NOTES / SI ----------
function ruleExamples(v: LessonV5, gc: GoalContent): string {
  const ruleZh = v.grammar.zh;
  const lines = gc.dialogue.filter((l) => l.zh.includes(ruleZh) || l.zh.includes(v.title_zh)).slice(0, 2);
  const picked = lines.length ? lines : gc.dialogue.slice(0, 2);
  return picked.map((l) => `• <b>${esc(l.zh)}</b> — ${esc(l.ru)}`).join("\n");
}
async function renderNotes(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV5(u.micro_id!);
  const gc = v.text;
  const text = `${V(ctx, "notes_intro", { anchor: esc(v.ruleAnchor) })}\n\n${V(ctx, "noticing_q", { examples: ruleExamples(v, gc) })}`;
  await replyHtml(ctx, text, optionsKb(u, v.noticing.options_ru, (o) => `a:NT:${o}`));
}
async function renderSi(ctx: Context, u: UserRow, microId?: string): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV5(microId ?? u.micro_id!);
  const kb = optionsKb(u, v.si.options_ru, (o) => (microId ? `a:RSI:${o}` : `a:SI:${o}`));
  kb.row().text(BTN.again, cb(u, "au:si"));
  await replyHtml(ctx, V(ctx, "si_q", { zh: esc(v.si.stimulus_zh), py: esc(v.si.stimulus_py) }), kb);
  const res = await sendAudio(ctx, v.si.stimulus_zh, { key: v.si.audio_ref, fallbackText: `🔊 ${v.si.stimulus_zh}`, caption: `<b>${esc(v.si.stimulus_zh)}</b> <code>${esc(v.si.stimulus_py)}</code>` });
  await trackAudio(ctx, u.tg_id, stepKey(u), res);
}

// ---------- DRILL / builder ----------
async function renderBuilderMessage(ctx: Context, u: UserRow, prompt: string, answer: string[], key: string): Promise<void> {
  const display = displayTokens(answer, key);
  const picks = getPicks(u);
  const used = picks.key === key ? picks.tokens : [];
  const sel = used.map((i) => display[i]).filter(Boolean);
  const text = `${prompt}\n\n${V(ctx, "builder")}\n\nТвой вариант: ${sel.length ? `<b>${esc(sel.join(" "))}</b>` : "…"} <i>(${sel.length}/${answer.length})</i>`;
  await replyHtml(ctx, text, builderKb(u, display, used));
}
async function renderDrill(ctx: Context, u: UserRow, i: number, microId?: string): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV5(microId ?? u.micro_id!);
  const d = v.drill[i];
  if (!d) {
    if (microId) return finishRemedial(ctx, u);
    const nu = transition(u.tg_id, { state: "SELF", step: "rp0" });
    return renderSelfTurn(ctx, nu, 0);
  }
  clearPicks(u.tg_id);
  const nu = getUser(u.tg_id)!;
  const prompt = `${V(ctx, "drill_intro", { n: i + 1, prompt: esc(d.prompt_ru) })}`;
  await renderBuilderMessage(ctx, nu, prompt, d.answer, microId ? `rem:${microId}:${i}` : `drill:${i}`);
}

// ---------- SELF (мини-ролевая 2 хода) ----------
function selfTurn(u: UserRow, idx: 0 | 1): { turn: RoleTurn; v: LessonV5 } {
  const v = lessonV5(u.micro_id!);
  return { turn: v.self.turns[idx], v };
}
async function renderSelfTurn(ctx: Context, u: UserRow, idx: 0 | 1): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const { turn } = selfTurn(u, idx);
  const prof = getProfile(u);
  const base = GOAL_ROLE[goalOf(u)].role;
  const role = prof?.name ? `${base} (${prof.name})` : base;
  const text = `🗣 ${esc(turn.bot_zh)} — ${esc(turn.bot_ru)}\n\n${V(ctx, "self_role", { role: esc(role), prompt: esc(turn.prompt_ru), skeleton: esc(turn.skeleton) })}\n<i>${GOAL_FRAME[goalOf(u)]}</i>`;
  await replyHtml(ctx, text, rowKb(u, [[BTN.show_answer, "q:SA"], [BTN.dont_know, "q:SD"]]));
}

async function handleSelfSubmit(ctx: Context, u: UserRow, text: string): Promise<void> {
  const st = u.step ?? "rp0";
  if (st !== "rp0" && st !== "rp1") { await replyHtml(ctx, V(ctx, "hint"), menu); return; }
  const idx = (st === "rp1" ? 1 : 0) as 0 | 1;
  const { turn, v } = selfTurn(u, idx);
  const m = microById(u.micro_id!)!;
  const known = selfKnown(m.id);
  const res = await checkSelf(text, { q_ru: turn.prompt_ru, q_zh: turn.skeleton, a_zh: turn.a_zh, a_ru: turn.a_ru, accepts: turn.accepts }, v.grammar, known, {
    enabled: AI_SELF_ON, credentials: process.env.GIGACHAT_CREDENTIALS, tgId: u.tg_id,
  });
  logEvent(u.tg_id, "self_submitted");
  logEvent(u.tg_id, `ai_self_verdict:${res.ai ?? "off"}`);
  if (res.accepted) {
    const show = res.showZh ?? turn.a_zh;
    let fb = V(ctx, "self_ok", { show: esc(show), ru: esc(turn.a_ru) });
    fb += `\n🗣 ${esc(turn.react_zh)} — ${esc(turn.react_ru)}`;
    if (res.level === 4) fb += "\n<i>Имя/своё слово — приняла без штрафа.</i>";
    if (res.level === 3) fb += "\n<i>Пиньинь поняла — вот иероглифы.</i>";
    if (res.hint_ru) fb += `\n${esc(res.hint_ru)}`;
    await replyHtml(ctx, fb);
  } else {
    srsAnswer(db, u.tg_id, "grammar", v.grammar.id, false, m.id);
    let fb = V(ctx, "recast", { a_zh: esc(turn.a_zh), a_ru: esc(turn.a_ru) });
    if (res.hint_ru) fb += `\n${esc(res.hint_ru)}`;
    await replyHtml(ctx, fb);
  }
  if (idx === 0) {
    const nu = transition(u.tg_id, { step: "rp1" });
    return renderSelfTurn(ctx, nu, 1);
  }
  const nu = transition(u.tg_id, { step: "sd" });
  await replyHtml(ctx, "Готово.", btnKb(nu, [["Итоги урока →", "q:SUM"]]));
}
async function advanceSelf(ctx: Context, u: UserRow): Promise<void> {
  const idx = (u.step ?? "rp0") === "rp1" ? 1 : 0;
  if (idx === 0) {
    const nu = transition(u.tg_id, { step: "rp1" });
    return renderSelfTurn(ctx, nu, 1);
  }
  const nu = transition(u.tg_id, { step: "sd" });
  await replyHtml(ctx, "Ок, идём дальше.", btnKb(nu, [["Итоги урока →", "q:SUM"]]));
}

// ---------- SUMMARY ----------
async function renderSummary(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV5(u.micro_id!);
  const m = microById(u.micro_id!)!;
  const wasDone = db.prepare("SELECT 1 FROM progress WHERE tg_id = ? AND micro_id = ?").get(u.tg_id, m.id);
  const wasFast = modeOf(u.tg_id, m.id) === "fast";
  if (!wasDone) { markCompleted(u.tg_id, m.id); logEvent(u.tg_id, "lesson_completed"); logEvent(u.tg_id, "day_active"); }
  if (wasFast) seedFastLesson(u.tg_id, m.id);
  setUser(u.tg_id, { assumed_ready: 1 });
  const streak = updateStreak(u.tg_id);
  const next = nextPlannedLesson(u.tg_id, u.goal ?? "self", new Set(completedMicros(u.tg_id)));
  const nu = transition(u.tg_id, { state: "PROGRESS", micro_id: null, step: null, picks: "{}" });
  let text = V(ctx, "summary", { can_do: esc(v.title_ru), streak, words: m.words.length });
  if (wasFast) text += "\n" + V(ctx, "fast_summary_note");
  await replyHtml(ctx, text);
  await maybeBonusPack(ctx, nu, m.parent);
  if (next) {
    const nm = microById(next);
    await replyHtml(ctx, V(ctx, "lesson_done", { next: esc(nm?.title_ru ?? next) }), rowKb(nu, [[BTN.new_lesson, "n:next"], [BTN.errors, "e:go"]]));
  } else {
    await replyHtml(ctx, V(ctx, "all_done"), rowKb(nu, [[BTN.errors, "e:go"], [BTN.today, "d:today"]]));
  }
}

// ---------- Бонус-пак (цель × тема 1–15), один раз на тему ----------
async function maybeBonusPack(ctx: Context, u: UserRow, parent: number): Promise<void> {
  if (parent < 1 || parent > 15) return;
  const goal = goalOf(u);
  const plan = getPlan(u.tg_id);
  if (plan && plan.packs_shown.includes(parent)) return;
  const pack = packFor(goal, parent);
  if (!pack) return;
  if (plan) setPlan(u.tg_id, { ...plan, packs_shown: [...plan.packs_shown, parent] });
  logEvent(u.tg_id, `bonus_shown_${goal}_${parent}`);
  const k = new InlineKeyboard();
  pack.words.forEach((w, i) => {
    k.text(`🔊 ${w[0]}`, cb(u, `au:bp:${goal}:${parent}:${i}`)).text(`➕ ${w[0]} — ${w[2]}`, cb(u, `bp:${goal}:${parent}:${i}`));
    k.row();
  });
  k.text("Не сейчас", cb(u, "q:BP"));
  await replyHtml(ctx, V(ctx, "bonus_pack", { title: esc(pack.title_ru) }), k);
}
async function onBonusAdd(ctx: Context, goal: string, parent: number, i: number): Promise<void> {
  const u = getUser(uid(ctx))!;
  const pack = packFor(goal, parent);
  if (!pack || i >= pack.words.length) return;
  const [zh, , ru] = pack.words[i];
  addBonus(db, u.tg_id, zh);
  logEvent(u.tg_id, `bonus_added_${goal}_${parent}`);
  await replyHtml(ctx, V(ctx, "bonus_added", { zh: esc(zh), ru: esc(ru) }));
}

// ---------- REMEDIAL ----------
function findRemedialRef(tg: number): string | null {
  return findRemedialRefDb(db as unknown as { prepare: (sql: string) => { get: (...args: unknown[]) => unknown } }, tg, nowIso());
}
async function maybeStartRemedial(ctx: Context, u: UserRow): Promise<boolean> {
  const ruleRef = findRemedialRef(u.tg_id);
  if (!ruleRef) return false;
  const micro = microOfRef(ruleRef);
  if (!micro) return false;
  const v = lessonV5(micro);
  db.prepare("INSERT INTO remedial_log (tg_id, rule_id, ts) VALUES (?, ?, ?)").run(u.tg_id, ruleRef, nowIso());
  logEvent(u.tg_id, "remedial_inserted");
  const nu = transition(u.tg_id, { state: "REMEDIAL", step: `rn:${micro}`, micro_id: null, picks: "{}" });
  await replyHtml(ctx, V(ctx, "remedial_intro", { rule: esc(v.grammar.ru) }));
  // noticing-вопрос
  const mini: UserRow = { ...nu, micro_id: micro };
  const gc = v.text;
  await replyHtml(ctx, V(ctx, "noticing_q", { examples: ruleExamples(v, gc) }), optionsKb(mini, v.noticing.options_ru, (o) => `a:RN:${o}`));
  return true;
}
async function renderRemedial(ctx: Context, u: UserRow): Promise<void> {
  const [phase, micro, si] = (u.step ?? "").split(":");
  if (phase === "rsi") return renderSi(ctx, u, micro);
  if (phase === "rd") return renderDrill(ctx, u, parseInt(si ?? "0", 10), micro);
  if (phase === "rn") {
    const v = lessonV5(micro);
    const gc = v.text;
    const mini: UserRow = { ...u, micro_id: micro };
    await replyHtml(ctx, V(ctx, "noticing_q", { examples: ruleExamples(v, gc) }), optionsKb(mini, v.noticing.options_ru, (o) => `a:RN:${o}`));
  }
}
async function finishRemedial(ctx: Context, u: UserRow): Promise<void> {
  const [, micro] = (u.step ?? "").split(":");
  const v = micro ? lessonV5(micro) : null;
  transition(u.tg_id, { state: "PROGRESS", step: null, micro_id: null });
  await replyHtml(ctx, V(ctx, "remedial_done", { rule: esc(v?.grammar.ru ?? "правило") }));
  return startNextLesson(ctx, getUser(u.tg_id)!);
}

// ---------- старт следующего урока (с ремедиацией) ----------
async function startNextLesson(ctx: Context, u: UserRow): Promise<void> {
  const tg = u.tg_id;
  const next = nextPlannedLesson(tg, u.goal ?? "self", new Set(completedMicros(tg)));
  if (!next) { await replyHtml(ctx, V(ctx, "all_done"), menu); return; }
  if (await maybeStartRemedial(ctx, u)) return;
  const mode = modeOf(tg, next);
  await replyHtml(ctx, V(ctx, mode === "fast" ? "first_lesson_fast" : "first_lesson"));
  logEvent(tg, `lesson_started_${mode}:${next}`);
  startLesson(tg, next, mode);
  return renderStep(ctx, getUser(tg)!);
}

/** Fast-fail (ошибка SI/DRILL в fast-уроке): mode=full, completed снят, переделка полным. */
async function fastFailLesson(ctx: Context, u: UserRow): Promise<void> {
  const tg = u.tg_id;
  const micro = u.micro_id!;
  fastFail(tg, micro);
  startLesson(tg, micro, "full");
  await replyHtml(ctx, V(ctx, "fast_fail"));
  return renderStep(ctx, getUser(tg)!);
}

// ---------- SRS_FREE ----------
function parseSfStep(step: string): { idx: number; score: number; refs: string[] } {
  const m = step.match(/^sf:(\d+):(\d+):0\|(.*)$/);
  if (!m) return { idx: 0, score: 0, refs: [] };
  return { idx: parseInt(m[1], 10), score: parseInt(m[2], 10), refs: m[3].split(",").filter(Boolean) };
}
async function handleErrors(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx))!;
  const tg = u.tg_id;
  const due = dueItems(db, tg, 0);
  if (due.length === 0) {
    const nd = nextDue(db, tg);
    const hours = nd ? Math.max(1, Math.round((nd.getTime() - Date.now()) / 3_600_000)) : 24;
    await replyHtml(ctx, V(ctx, "errors_empty", { hours }), rowKb(u, [[BTN.new_lesson, "n:next"], [BTN.today, "d:today"]]));
    return;
  }
  const refs = due.slice(0, 10).map((d) => d.ref_id);
  // interleaving: ≥1 старый элемент не из текущего урока
  const current = nextPlannedLesson(tg, u.goal ?? "self", new Set(completedMicros(tg)));
  if (current && !refs.some((r) => microOfRef(r) !== current)) {
    const other = db.prepare(`
      SELECT ref_id FROM srs_items WHERE tg_id = ? AND ref_id NOT IN (${refs.map(() => "?").join(",") || "''"})
        AND NOT (interval_days >= 16 AND streak >= 4) ORDER BY due_at ASC LIMIT 1
    `).get(tg, ...refs) as { ref_id: string } | undefined;
    if (other) refs.push(other.ref_id);
  }
  const nu = transition(tg, { state: "SRS_FREE", step: `sf:0:0:0|${refs.join(",")}` });
  await replyHtml(ctx, V(ctx, "srs_free", { n: refs.length }));
  return renderSrs(ctx, nu);
}
async function renderSrs(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const { idx, refs } = parseSfStep(u.step ?? "");
  const ref = refs[idx];
  if (!ref) return finishSrs(ctx, u, parseSfStep(u.step ?? "").score, refs.length);
  const kind = kindOf(ref);
  const item = getItem(db, u.tg_id, kind, ref);
  const prod = (item?.interval_days ?? 0) >= 4;
  const head = (q: string) => V(ctx, "srs_question", { n: idx + 1, total: refs.length, q });
  if (kind === "word") {
    const w = WORD_INDEX[ref];
    if (!w) {
      const b = bonusWord(ref);
      const o = bonusWordOptions(ref);
      if (!b || !o) return advanceSrs(ctx, u, true);
      const q = head(V(ctx, "q_word", { zh: esc(b.zh), py: esc(b.py) }));
      await replyHtml(ctx, q, optionsKb(u, o.opts, (x) => `a:SF:${idx}:${x}`));
      return;
    }
    const o = prod ? wordOptionsZh(ref.slice(1)) : wordOptions(ref);
    const q = head(prod ? V(ctx, "q_word_zh", { ru: esc(w[2]) }) : V(ctx, "q_word", { zh: esc(w[0]), py: esc(w[1]) }));
    await replyHtml(ctx, q, optionsKb(u, o.opts, (x) => `a:SF:${idx}:${x}`));
    return;
  }
  if (prod) {
    const micro = microOfRef(ref);
    const lv = micro && lessonV5(micro);
    if (lv) {
      const key = `sf:${ref}`;
      if (getPicks(u).key !== key) clearPicks(u.tg_id);
      return renderBuilderMessage(ctx, getUser(u.tg_id)!, `${head(`🧩 ${V(ctx, "q_builder", { ru: esc(lv.title_ru) })}`)}`, lv.builder.answer, key);
    }
  }
  const o = grammarOptions(ref);
  await replyHtml(ctx, head(V(ctx, "q_grammar")), optionsKb(u, o.opts, (x) => `a:SF:${idx}:${x}`));
}
async function advanceSrs(ctx: Context, u: UserRow, ok: boolean): Promise<void> {
  const st = parseSfStep(u.step ?? "");
  const nscore = st.score + (ok ? 1 : 0);
  if (st.idx + 1 < st.refs.length) {
    const nu = transition(u.tg_id, { step: `sf:${st.idx + 1}:${nscore}:0|${st.refs.join(",")}` });
    clearPicks(u.tg_id);
    return renderSrs(ctx, nu);
  }
  return finishSrs(ctx, u, nscore, st.refs.length);
}
async function finishSrs(ctx: Context, u: UserRow, score: number, total: number): Promise<void> {
  logEvent(u.tg_id, "srs_done");
  logEvent(u.tg_id, "day_active");
  updateStreak(u.tg_id);
  const remaining = dueItems(db, u.tg_id, 0).length;
  const nu = transition(u.tg_id, { state: "PROGRESS", step: null });
  await replyHtml(ctx, V(ctx, "srs_done", { correct: score, total }));
  const rows: [string, string][] = [];
  if (remaining > 0) rows.push([V(ctx, "srs_more", { n: Math.min(10, remaining) }), "e:more"]);
  rows.push([BTN.new_lesson, "n:next"]);
  await replyHtml(ctx, V(ctx, "menu"), rowKb(nu, rows));
}

// ---------- builder context ----------
interface BuilderCtx { key: string; answer: string[]; tokens: string[]; kind: "notes" | "drill" | "warmup" | "srs" | "rem"; ref?: string; drillIdx?: number; micro?: string }
function currentBuilder(u: UserRow): BuilderCtx | null {
  if (u.state === "NOTES" && u.step === "nb") {
    const v = lessonV5(u.micro_id!);
    return { key: "notes", answer: v.builder.answer, tokens: displayTokens(v.builder.answer, "notes"), kind: "notes" };
  }
  if (u.state === "DRILL" && (u.step ?? "").startsWith("dr:")) {
    const i = parseInt((u.step ?? "dr:0").split(":")[1], 10);
    const v = lessonV5(u.micro_id!);
    const d = v.drill[i];
    if (!d) return null;
    return { key: `drill:${i}`, answer: d.answer, tokens: displayTokens(d.answer, `drill:${i}`), kind: "drill", drillIdx: i };
  }
  if (u.state === "WARMUP" && (u.step ?? "").startsWith("gb:")) {
    const ref = (u.step ?? "gb:").split(":")[1];
    const micro = microOfRef(ref);
    const lv = micro && lessonV5(micro);
    if (!lv) return null;
    return { key: `wu:${ref}`, answer: lv.builder.answer, tokens: displayTokens(lv.builder.answer, `wu:${ref}`), kind: "warmup", ref };
  }
  if (u.state === "SRS_FREE") {
    const st = parseSfStep(u.step ?? "");
    const ref = st.refs[st.idx];
    if (!ref || kindOf(ref) !== "grammar") return null;
    const micro = microOfRef(ref);
    const lv = micro && lessonV5(micro);
    if (!lv) return null;
    return { key: `sf:${ref}`, answer: lv.builder.answer, tokens: displayTokens(lv.builder.answer, `sf:${ref}`), kind: "srs", ref };
  }
  if (u.state === "REMEDIAL" && (u.step ?? "").startsWith("rd:")) {
    const [, micro, si] = (u.step ?? "").split(":");
    const i = parseInt(si ?? "0", 10);
    const lv = lessonV5(micro);
    const d = lv.drill[i];
    if (!d) return null;
    const key = `rem:${micro}:${i}`;
    return { key, answer: d.answer, tokens: displayTokens(d.answer, key), kind: "rem", micro, drillIdx: i };
  }
  return null;
}

async function onBuilderToken(ctx: Context, iStr: string): Promise<void> {
  const u = getUser(uid(ctx))!;
  const bc = currentBuilder(u);
  if (!bc) return;
  const k = parseInt(iStr, 10);
  if (Number.isNaN(k) || k < 0 || k >= bc.tokens.length) return;
  let picks = getPicks(u);
  if (picks.key !== bc.key) picks = { key: bc.key, tokens: [] };
  if (picks.tokens.includes(k) || picks.tokens.length >= bc.answer.length) return;
  picks.tokens.push(k);
  savePicks(u.tg_id, picks);
  const sel = picks.tokens.map((x) => bc.tokens[x]);
  if (sel.length < bc.answer.length) {
    const nu = getUser(u.tg_id)!;
    const prompt = bc.kind === "notes" ? `🧩 Собери: <b>${esc(lessonV5(u.micro_id!).builder.prompt_ru)}</b>` : "🧩 Собери фразу";
    await editQ(ctx, `${prompt}\n\nТвой вариант: <b>${esc(sel.join(" "))}</b> <i>(${sel.length}/${bc.answer.length})</i>`, builderKb(nu, bc.tokens, picks.tokens));
    return;
  }
  savePicks(u.tg_id, { key: "", tokens: [] });
  const ok = sel.every((t, i) => t === bc.answer[i]);
  const full = bc.answer.join("");
  if (bc.kind === "notes") {
    const v = lessonV5(u.micro_id!);
    if (!ok) srsAnswer(db, u.tg_id, "grammar", v.grammar.id, false, u.micro_id!);
    const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(full), why: esc(shortWhy(v.grammar.explain)) });
    const nu = transition(u.tg_id, { step: "sb" });
    await editQ(ctx, fb);
    await replyHtml(ctx, "Теперь применим форму на смысле →", btnKb(nu, [["К применению →", "q:SI"]]));
  } else if (bc.kind === "drill" || bc.kind === "rem") {
    const micro = bc.micro ?? u.micro_id!;
    const v = lessonV5(micro);
    const d = v.drill[bc.drillIdx!];
    if (!ok) srsAnswer(db, u.tg_id, "grammar", d.g, false, micro);
    const prev = bc.drillIdx! > 0 ? v.drill[bc.drillIdx! - 1].answer : v.builder.answer;
    let why = "один слот заменён";
    if (d.kind === "transform") {
      const diffIdx = d.answer.findIndex((t, i2) => prev[i2] !== t);
      if (prev.length !== d.answer.length) why = d.answer.length > prev.length ? `добавили «${d.answer.find((t) => !prev.includes(t)) ?? ""}»` : `убрали «${prev.find((t) => !d.answer.includes(t)) ?? ""}»`;
      else if (diffIdx >= 0) why = `заменили «${prev[diffIdx]}» → «${d.answer[diffIdx]}»`;
    }
    const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(full), why: esc(why) });
    await editQ(ctx, fb);
    if (!ok && bc.kind === "drill" && modeOf(u.tg_id, micro) === "fast") return fastFailLesson(ctx, getUser(u.tg_id)!);
    const nu = getUser(u.tg_id)!;
    const more = bc.drillIdx! + 1 < v.drill.length;
    const nextLabel = more ? "Дальше →" : (bc.kind === "rem" ? "К уроку →" : "Про себя →");
    const nextCode = more ? (bc.kind === "rem" ? `q:RD:${bc.drillIdx! + 1}` : `q:D:${bc.drillIdx! + 1}`) : (bc.kind === "rem" ? "q:REND" : "q:S");
    await replyHtml(ctx, `Шаг ${bc.drillIdx! + 1}/${v.drill.length} готов.`, btnKb(nu, [[nextLabel, nextCode]]));
  } else if (bc.kind === "warmup") {
    const ref = bc.ref!;
    const micro = microOfRef(ref);
    const lv = micro && lessonV5(micro);
    srsAnswer(db, u.tg_id, "grammar", ref, ok, micro ?? u.micro_id ?? "");
    const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(full), why: esc(lv ? shortWhy(lv.grammar.explain) : "правило") });
    const nu = transition(u.tg_id, { step: "done" });
    await editQ(ctx, fb);
    await replyHtml(ctx, "Готово.", btnKb(nu, [["К диалогу →", "q:WT"]]));
  } else if (bc.kind === "srs") {
    const ref = bc.ref!;
    const micro = microOfRef(ref);
    const lv = micro && lessonV5(micro);
    srsAnswer(db, u.tg_id, "grammar", ref, ok, "SF");
    const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(full), why: esc(lv ? shortWhy(lv.grammar.explain) : "правило") });
    await editQ(ctx, fb);
    return advanceSrs(ctx, getUser(u.tg_id)!, ok);
  }
}

// ---------- /today, /progress, /plan, /start, /reset ----------
async function handleToday(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx)) ?? ensureUser(uid(ctx));
  const tg = u.tg_id;
  if (!u.profile_json && !u.level_start) { transition(tg, { state: "ONBOARD_FREE", step: null }); return showStart(ctx); }
  if (u.state && LEGACY_LESSON_STATES.has(u.state)) {
    const micro = (u.micro_id && microById(u.micro_id)) ? u.micro_id : nextPlannedLesson(tg, u.goal ?? "self", new Set(completedMicros(tg)));
    if (micro) { const nu = transition(tg, { state: "WARMUP", micro_id: micro, step: "wu", picks: "{}" }); return renderStep(ctx, nu); }
  }
  if (u.state && (LESSON_STATES.includes(u.state as never) || ["SRS_FREE", "ADAPTIVE_TEST", "REMEDIAL", "ZERO_SOFT", "ONBOARD_FREE", "ONBOARD_GOAL", "ONBOARD_LEVEL"].includes(u.state))) {
    await replyHtml(ctx, V(ctx, "today"));
    return renderStep(ctx, getUser(tg)!);
  }
  const due = dueItems(db, tg, 0).length;
  const next = nextPlannedLesson(tg, u.goal ?? "self", new Set(completedMicros(tg)));
  if (!next && due === 0) {
    const already = u.plan_date === todayIso();
    if (!already) setUser(tg, { plan_date: todayIso() });
    await replyHtml(ctx, already ? V(ctx, "menu") : V(ctx, "plan_done"), menu);
    return;
  }
  await replyHtml(ctx, V(ctx, "plan", { due }));
  if (due > 0) { await replyHtml(ctx, V(ctx, "menu"), rowKb(u, [[BTN.errors, "e:go"], [BTN.new_lesson, "n:next"]])); return; }
  return startNextLesson(ctx, u);
}

async function handleProgress(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx))!;
  const st = progressStats(u.tg_id);
  const weak = st.topWeak.slice(0, 3);
  const body =
    `📊 Уроки: ${st.micros}/${st.micros_total} (тем ${st.parents}/${st.parents_total})\n` +
    `Слова: ${st.words}/${st.words_total}\nТочность: ${st.accuracy}%\n🔥 Серия: ${st.streak} дн.\n` +
    (weak.length ? "\nТоп слабых мест:\n" + weak.map((w) => "• " + esc(w.label)).join("\n") : "");
  await replyHtml(ctx, body, rowKb(u, [[BTN.errors, "e:go"], [BTN.new_lesson, "n:next"]]));
}

async function handlePlan(ctx: Context, text: string): Promise<void> {
  const u = getUser(uid(ctx))!;
  const tg = u.tg_id;
  const arg = text.replace(/^\/plan(@\w+)?\s*/i, "").trim();
  let plan = getPlan(tg);
  if (!plan) {
    const profile = getProfile(u) ?? fallbackProfile(u.goal ?? "self", 1, "");
    plan = fallbackPlan(u.goal ?? "self", new Set(completedMicros(tg)), profile);
    setPlan(tg, plan);
  }
  if (!arg) {
    await replyHtml(ctx, V(ctx, "plan_show", { topics: planSummaryText(plan), rationale: esc(plan.rationale) }));
    return;
  }
  const req = parsePlanRequest(arg);
  if (!req.changed.length) {
    await replyHtml(ctx, V(ctx, "plan_ask"));
    return;
  }
  const next = applyPlanRequest(plan, req);
  setPlan(tg, next);
  logEvent(tg, `plan_changed:${req.changed.join("+").slice(0, 80)}`);
  await replyHtml(ctx, V(ctx, "plan_rebuilt", { changed: esc(req.changed.join("; ")), topics: planSummaryText(next), rationale: esc(next.rationale) }));
}

async function handleReset(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx))!;
  await replyHtml(ctx, V(ctx, "reset_confirm"), rowKb(u, [[BTN.reset_yes, "reset:yes"], [BTN.reset_no, "reset:no"]]));
}
async function doReset(ctx: Context): Promise<void> {
  const tg = uid(ctx);
  db.prepare("DELETE FROM progress WHERE tg_id = ?").run(tg);
  db.prepare("DELETE FROM srs_items WHERE tg_id = ?").run(tg);
  db.prepare("DELETE FROM answers_log WHERE tg_id = ?").run(tg);
  db.prepare("DELETE FROM remedial_log WHERE tg_id = ?").run(tg);
  transition(tg, {
    level_start: null, goal: null, state: "ONBOARD_FREE", micro_id: null, step: null, picks: "{}", streak: 0,
    last_active_date: null, tones_weak: 0, layout_shown: 0, plan_date: null, plan_json: null, profile_json: null,
    placement_json: null, assumed_ready: 1,
  });
  await replyHtml(ctx, V(ctx, "reset_done"));
  return showStart(ctx);
}

// ---------- renderStep ----------
async function renderStep(ctx: Context, u: UserRow): Promise<void> {
  const st = u.state;
  const step = u.step ?? "";
  switch (st) {
    case "ONBOARD_FREE": return showStart(ctx);
    case "ONBOARD_GOAL": return showFallbackGoal(ctx);
    case "ONBOARD_LEVEL": return showFallbackLevel(ctx);
    case "ZERO_SOFT": return renderZeroSoft(ctx, u);
    case "ADAPTIVE_TEST": return renderTestQuestion(ctx, u);
    case "ZERO_MODULE": {
      if ((u.step ?? "").startsWith("zq:") || (u.step ?? "").startsWith("tq:")) return renderToneQuestion(ctx, u);
      if ((u.step ?? "") === "zp") return replyHtml(ctx, V(ctx, "kb_note"), menu);
      return;
    }
    case "WARMUP": return renderWarmup(ctx, u);
    case "TEXT": return renderTextStep(ctx, u);
    case "WORDS":
      if (step.startsWith("wm:")) return renderWordTask(ctx, u, parseInt(step.split(":")[1] ?? "0", 10));
      return renderWords(ctx, u);
    case "NOTES":
      if (step === "nb") {
        const v = lessonV5(u.micro_id!);
        return renderBuilderMessage(ctx, u, `🧩 Собери: <b>${esc(v.builder.prompt_ru)}</b>`, v.builder.answer, "notes");
      }
      if (step === "si" || step === "sb") return renderSi(ctx, u);
      return renderNotes(ctx, u);
    case "DRILL": {
      const i = parseInt((step || "dr:0").split(":")[1] ?? "0", 10);
      if (getPicks(u).key === `drill:${i}`) {
        const v = lessonV5(u.micro_id!);
        return renderBuilderMessage(ctx, u, V(ctx, "drill_intro", { n: i + 1, prompt: esc(v.drill[i].prompt_ru) }), v.drill[i].answer, `drill:${i}`);
      }
      return renderDrill(ctx, u, i);
    }
    case "SELF":
      if (step === "rp1") return renderSelfTurn(ctx, u, 1);
      if (step === "sd" || step === "sds") {
        const nu = getUser(u.tg_id)!;
        return replyHtml(ctx, "Готово.", btnKb(nu, [["Итоги урока →", "q:SUM"]]));
      }
      return renderSelfTurn(ctx, u, 0);
    case "SUMMARY": return renderSummary(ctx, u);
    case "REMEDIAL": return renderRemedial(ctx, u);
    case "SRS_FREE": return renderSrs(ctx, u);
    default: {
      if (!u.profile_json && !u.level_start) return showStart(ctx);
      const next = nextPlannedLesson(u.tg_id, u.goal ?? "self", new Set(completedMicros(u.tg_id)));
      if (next) return startNextLesson(ctx, u);
      return replyHtml(ctx, `${BOT_PROFILE.name}\n\n${V(ctx, "menu")}`, menu);
    }
  }
}

// ---------- tone quiz (ZERO_MODULE /tones) ----------
async function renderToneQuestion(ctx: Context, u: UserRow): Promise<void> {
  const { i, score, tryN, fail } = parseToneStep(u.step ?? "zq:0:0:0:0");
  const seq = zeroSeq(u.tg_id);
  const text = V(ctx, "tone_test", { n: i + 1, total: seq.length });
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  if (fail >= 2) {
    const target = seq[i];
    await replyHtml(ctx, V(ctx, "tone_visual", { zh: TONE_ZH[target] }), optionsKb(u, TONE_PY, (o) => `t:${o}`));
    return;
  }
  const res = await sendAudio(ctx, TONE_ZH[seq[i]], { fallbackText: `🔊 Слог «ма», вариант ${seq[i] + 1}`, caption: `🎧 ${text}`, replyMarkup: toneKb(u, true) });
  await trackAudio(ctx, u.tg_id, stepKey(u), res);
  if (!res.ok) {
    const nf = fail + 1;
    const nu = transition(u.tg_id, { step: `${parseToneStep(u.step ?? "zq:0:0:0:0").prefix}:${i}:${score}:${tryN}:${nf}` });
    if (nf >= 2) await replyHtml(ctx, V(ctx, "tone_visual", { zh: TONE_ZH[seq[i]] }), optionsKb(nu, TONE_PY, (o) => `t:${o}`));
  }
}
async function onTone(ctx: Context, idxStr: string): Promise<void> {
  const u = getUser(uid(ctx))!;
  if (u.state === "ZERO_SOFT") {
    const seq = zeroSeq(u.tg_id);
    await replyHtml(ctx, V(ctx, "tone_any_ok", { tone: seq[0] + 1 }));
    const plan = getPlan(u.tg_id) ?? fallbackPlan(u.goal ?? "self", new Set(completedMicros(u.tg_id)), getProfile(u) ?? undefined);
    setPlan(u.tg_id, plan);
    return showPlanAndStart(ctx, getUser(u.tg_id)!, plan, plan.source);
  }
  if (u.state !== "ZERO_MODULE") return;
  const { prefix, i, score, tryN } = parseToneStep(u.step ?? "zq:0:0:0:0");
  const seq = zeroSeq(u.tg_id);
  const target = seq[i];
  const ok = parseInt(idxStr, 10) === target;
  const sc = score + (ok ? 1 : 0);
  const fb = V(ctx, ok ? "tone_ok" : "tone_wrong", { tone: target + 1 });
  if (i + 1 < seq.length) {
    const nu = transition(u.tg_id, { step: `${prefix}:${i + 1}:${sc}:${tryN}:0` });
    await replyHtml(ctx, fb);
    return renderToneQuestion(ctx, nu);
  }
  if (sc >= 4) {
    await replyHtml(ctx, `${fb}\n\n${V(ctx, "tone_pass", { score: sc })}`);
    if (prefix === "tq") {
      transition(u.tg_id, { state: "PROGRESS", step: null });
      return replyHtml(ctx, V(ctx, "menu"), menu);
    }
    transition(u.tg_id, { state: "PROGRESS", step: null });
    return replyHtml(ctx, V(ctx, "menu"), menu);
  }
  if (tryN >= 1) {
    const nu = transition(u.tg_id, { step: `${prefix}:0:0:${tryN}:0` });
    await replyHtml(ctx, V(ctx, "tone_fail", { score: sc }));
    return replyHtml(ctx, "Выбери:", btnKb(nu, [[V(ctx, "tone_continue"), `z:skip:${prefix}`]]));
  }
  const nu = transition(u.tg_id, { step: `${prefix}:0:0:${tryN + 1}:0` });
  await replyHtml(ctx, V(ctx, "tone_fail", { score: sc }));
  await replyHtml(ctx, "Повторим?", btnKb(nu, [["Попробовать ещё раз", `z:quiz:${prefix}:${tryN + 1}`]]));
}

// ---------- команды ----------
bot.command("start", async (ctx) => {
  await enqueue(uid(ctx), async () => {
    const u = ensureUser(uid(ctx));
    if (!u.profile_json && !u.level_start) { transition(uid(ctx), { state: "ONBOARD_FREE", step: null }); return showStart(ctx); }
    if (u.state && LEGACY_LESSON_STATES.has(u.state)) {
      const micro = (u.micro_id && microById(u.micro_id)) ? u.micro_id : nextPlannedLesson(uid(ctx), u.goal ?? "self", new Set(completedMicros(uid(ctx))));
      if (micro) { const nu = transition(uid(ctx), { state: "WARMUP", micro_id: micro, step: "wu", picks: "{}" }); return renderStep(ctx, nu); }
    }
    if (u.state && (LESSON_STATES.includes(u.state as never) || ["SRS_FREE", "ADAPTIVE_TEST", "REMEDIAL", "ZERO_SOFT"].includes(u.state))) return renderStep(ctx, u);
    await replyHtml(ctx, `${BOT_PROFILE.name}\n\n${BOT_PROFILE.description}`, menu);
    return handleToday(ctx);
  });
});
bot.command("today", (ctx) => enqueue(uid(ctx), () => handleToday(ctx)));
bot.command("progress", (ctx) => enqueue(uid(ctx), () => handleProgress(ctx)));
bot.command("errors", (ctx) => enqueue(uid(ctx), () => handleErrors(ctx)));
bot.command("plan", (ctx) => enqueue(uid(ctx), () => handlePlan(ctx, ctx.message?.text ?? "")));
bot.command("goal", (ctx) => enqueue(uid(ctx), async () => {
  await replyHtml(ctx, "Выбери новую цель — план пересоберу:");
  return showFallbackGoal(ctx);
}));
bot.command("help", (ctx) => enqueue(uid(ctx), async () => { await replyHtml(ctx, V(ctx, "help"), menu); }));
bot.command("tones", (ctx) => enqueue(uid(ctx), async () => {
  const nu = transition(uid(ctx), { state: "ZERO_MODULE", step: "tq:0:0:0:0" });
  await replyHtml(ctx, "🎧 Быстрая тренировка тонов: 5 вопросов.");
  return renderToneQuestion(ctx, nu);
}));
bot.command("notifications", (ctx) => enqueue(uid(ctx), async () => {
  const arg = (ctx.message?.text ?? "").split(/\s+/)[1]?.toLowerCase();
  const u = ensureUser(uid(ctx));
  if (arg === "on" || arg === "off") { setUser(u.tg_id, { reminders: arg === "on" ? 1 : 0 }); await replyHtml(ctx, arg === "on" ? "🔔 Напоминания включены." : "🔕 Напоминания выключены.", menu); }
  else await replyHtml(ctx, `Напоминания сейчас: ${u.reminders ? "включены" : "выключены"}. Используй /notifications on или /notifications off.`, menu);
}));
bot.command("reset", (ctx) => enqueue(uid(ctx), () => handleReset(ctx)));

// ---------- callback router ----------
bot.on("callback_query:data", async (ctx) => {
  const tg = uid(ctx);
  const raw = ctx.callbackQuery.data ?? "";
  await enqueue(tg, async () => {
    const u = ensureUser(tg);
    const { payload, ver } = parseCb(raw);
    if (ver === null || ver !== (u.state_version ?? 0)) {
      await ctx.answerCallbackQuery({ text: "Кнопка устарела. Нажми 📅 Сегодня", show_alert: false }).catch(() => {});
      return;
    }
    try { await handleCallback(ctx, u, payload); }
    catch (e) { console.error("callback error:", e); }
    finally { await ctx.answerCallbackQuery().catch(() => {}); }
  });
});

async function handleCallback(ctx: Context, _u0: UserRow, data: string): Promise<void> {
  const [head, ...rest] = data.split(":");
  const u = getUser(uid(ctx))!;
  switch (head) {
    case "ob": return showFallbackGoalWithState(ctx);
    case "g": return onGoalCb(ctx, rest[0] ?? "");
    case "l": return onFallbackLevel(ctx, rest[0] ?? "1");
    case "a": return onAnswer(ctx, rest);
    case "q": return onQuizNext(ctx, rest);
    case "bi": return onBuilderToken(ctx, rest[0] ?? "");
    case "br": return onBuilderReset(ctx);
    case "au": return onAudioCb(ctx, rest);
    case "co": return onComponentsCb(ctx, parseInt(rest[0] ?? "0", 10));
    case "t": return onTone(ctx, rest[0] ?? "0");
    case "z": return onZeroCb(ctx, rest);
    case "n": { void u; return onNext(ctx); }
    case "bp": return onBonusAdd(ctx, rest[0] ?? "self", parseInt(rest[1] ?? "0", 10), parseInt(rest[2] ?? "0", 10));
    case "e": return handleErrors(ctx);
    case "d": if (rest[0] === "today") return handleToday(ctx); return;
    case "reset": return rest[0] === "yes" ? doReset(ctx) : handleToday(ctx);
  }
}
async function showFallbackGoalWithState(ctx: Context): Promise<void> {
  if (getUser(uid(ctx))!.state !== "ONBOARD_FREE") { await replyHtml(ctx, V(ctx, "hint"), menu); return; }
  transition(uid(ctx), { state: "ONBOARD_GOAL", step: null });
  return showFallbackGoal(ctx);
}
async function onGoalCb(ctx: Context, goal: string): Promise<void> {
  const tg = uid(ctx);
  if (!GOALS.includes(goal as Goal)) return;
  const u = transition(tg, { goal });
  if (u.state === "ONBOARD_GOAL" || !u.profile_json) {
    const nu = transition(tg, { state: "ONBOARD_LEVEL", step: null });
    return showFallbackLevel(ctx);
  }
  await replyHtml(ctx, V(ctx, "goal_change", { goal: GOAL_LABEL[goal] ?? goal }));
  if (LESSON_STATES.includes(u.state as never)) return renderStep(ctx, u);
  return replyHtml(ctx, V(ctx, "menu"), menu);
}

async function onZeroCb(ctx: Context, rest: string[]): Promise<void> {
  const tg = uid(ctx);
  const action = rest[0];
  if (action === "quiz") {
    const prefix = rest[1] === "tq" ? "tq" : "zq";
    const tryN = parseInt(rest[2] ?? "0", 10);
    const nu = transition(tg, { state: "ZERO_MODULE", step: `${prefix}:0:0:${tryN}:0` });
    return renderToneQuestion(ctx, nu);
  }
  if (action === "skip") {
    const prefix = rest[1] === "tq" ? "tq" : "zq";
    setUser(tg, { tones_weak: 1 });
    transition(tg, { state: "PROGRESS", step: null });
    return replyHtml(ctx, V(ctx, "menu"), menu);
  }
  if (action === "done") {
    transition(tg, { state: "ONBOARD_LEVEL", step: null });
    return showFallbackLevel(ctx);
  }
}

async function onAudioCb(ctx: Context, rest: string[]): Promise<void> {
  const u = getUser(uid(ctx))!;
  const kind = rest[0];
  if (kind === "dlg" && u.state === "TEXT") {
    const v = lessonV5(u.micro_id!);
    const gc = v.text;
    const full = (u.step ?? "") === "s2" || (u.step ?? "") === "dq";
    return sendDlgAudio(ctx, u, v, gc, full);
  }
  if (kind === "bp") {
    const goal = rest[1] ?? "self";
    const parent = parseInt(rest[2] ?? "0", 10);
    const i = parseInt(rest[3] ?? "0", 10);
    const w = packFor(goal, parent)?.words[i];
    if (!w) return;
    const res = await sendAudio(ctx, w[0], { caption: `<b>${esc(w[0])}</b> <code>${esc(w[1])}</code> — ${esc(w[2])}`, fallbackText: `🔊 ${esc(w[0])} (${esc(w[1])}) — ${esc(w[2])}` });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    return;
  }
  if (kind === "w" && u.state === "WORDS") {
    const v = lessonV5(u.micro_id!);
    const w = v.words[parseInt(rest[1] ?? "0", 10)];
    if (!w) return;
    const res = await sendAudio(ctx, w.zh, { caption: `<b>${esc(w.zh)}</b> <code>${esc(w.py)}</code> — ${esc(w.ru)}`, fallbackText: `🔊 ${esc(w.zh)} (${esc(w.py)}) — ${esc(w.ru)}` });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    return;
  }
  if (kind === "wt" && u.state === "WORDS") {
    const m = microById(u.micro_id!)!;
    const t = wordTasks(m.id, m)[parseInt(rest[1] ?? "0", 10)];
    if (t?.audioText) {
      const res = await sendAudio(ctx, t.audioText, { caption: "🎧 Слушай", fallbackText: `🔊 ${t.audioText}` });
      await trackAudio(ctx, u.tg_id, stepKey(u), res);
    }
    return;
  }
  if (kind === "si") {
    const micro = u.state === "REMEDIAL" ? (u.step ?? "").split(":")[1] : u.micro_id!;
    const v = micro && lessonV5(micro);
    if (!v) return;
    const res = await sendAudio(ctx, v.si.stimulus_zh, { key: v.si.audio_ref, caption: `<b>${esc(v.si.stimulus_zh)}</b> <code>${esc(v.si.stimulus_py)}</code>`, fallbackText: `🔊 ${v.si.stimulus_zh}` });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    return;
  }
  if (kind === "soft") {
    const idx = parseInt(rest[1] ?? "0", 10);
    const res = await sendAudio(ctx, TONE_ZH[idx] ?? TONE_ZH[0], { caption: `${TONE_ZH[idx]} ${TONE_PY[idx]}`, fallbackText: `🔊 ${TONE_ZH[idx]} ${TONE_PY[idx]}` });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    return;
  }
  if (kind === "toneintro") {
    const idx = parseInt(rest[1] ?? "0", 10);
    const res = await sendAudio(ctx, TONE_ZH[idx] ?? TONE_ZH[0], { caption: `${TONE_ZH[idx]} ${TONE_PY[idx]}`, fallbackText: `🔊 ${TONE_ZH[idx]} ${TONE_PY[idx]}` });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    return;
  }
  if (kind === "tone") {
    const { i } = parseToneStep(u.step ?? "zq:0:0:0:0");
    const seq = zeroSeq(u.tg_id);
    const res = await sendAudio(ctx, TONE_ZH[seq[i]], { caption: `🎧 ${V(ctx, "tone_test", { n: i + 1, total: seq.length })}`, fallbackText: `🔊 Слог «ма», вариант ${seq[i] + 1}`, replyMarkup: toneKb(getUser(u.tg_id)!, true) });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
  }
}

async function onComponentsCb(ctx: Context, i: number): Promise<void> {
  const u = getUser(uid(ctx))!;
  if (u.state !== "WORDS") return;
  const v = lessonV5(u.micro_id!);
  const w = v.words[i];
  if (!w) return;
  const hints = w.components.map((c) => `${c.ch}: ${c.hint}`).join("; ");
  await replyHtml(ctx, V(ctx, "components", { zh: esc(w.zh), hints: esc(hints), anchor: esc(w.anchor) }));
}

async function onNext(ctx: Context): Promise<void> {
  const tg = uid(ctx);
  const u = getUser(tg)!;
  if (u.state === "SRS_FREE") { transition(tg, { state: "PROGRESS", step: null }); return replyHtml(ctx, V(ctx, "menu"), menu); }
  return startNextLesson(ctx, u);
}

async function onQuizNext(ctx: Context, rest: string[]): Promise<void> {
  const tg = uid(ctx);
  const scope = rest[0] ?? "";
  const arg = rest[1] ?? "0";
  const n = parseInt(arg, 10);
  const u = getUser(tg)!;
  if (scope === "BP") return replyHtml(ctx, V(ctx, "menu"), menu);
  if (scope === "ZS") {
    if (u.state !== "ZERO_SOFT") return;
    const nu = transition(tg, { step: "q" });
    return renderZeroSoft(ctx, nu);
  }
  if (scope === "WT" && u.state === "WARMUP") return goText(ctx, u);
  if (scope === "TXT") {
    if (u.state !== "TEXT") return;
    if (arg === "listen") { const nu = transition(tg, { step: "s1q" }); return renderTextStep(ctx, nu); }
    if (arg === "tg") { const nu = transition(tg, { step: "gq" }); return renderTextStep(ctx, nu); }
    if (arg === "esc") {
      if ((u.step ?? "") === "s1q") { const nu = transition(tg, { step: "gq" }); return renderTextStep(ctx, nu); }
      const nu = transition(tg, { step: "s2" }); return renderTextStep(ctx, nu);
    }
    if (arg === "detail") { const nu = transition(tg, { step: "dq" }); return renderTextStep(ctx, nu); }
    return;
  }
  if (scope === "WM" && u.state === "WORDS") {
    const m = microById(u.micro_id!)!;
    const tasks = wordTasks(m.id, m);
    if (n < tasks.length) { const nu = transition(tg, { step: `wm:${n}` }); return renderWordTask(ctx, nu, n); }
    const nu = transition(tg, { state: "NOTES", step: "n" });
    return renderNotes(ctx, nu);
  }
  if (scope === "W" && u.state === "TEXT") {
    const nu = transition(tg, { state: "WORDS", step: "w" });
    return renderWords(ctx, nu);
  }
  if (scope === "N" && u.state === "WORDS") {
    const nu = transition(tg, { state: "NOTES", step: "n" });
    return renderNotes(ctx, nu);
  }
  if (scope === "NB" && u.state === "NOTES") {
    const nu = transition(tg, { step: "nb" });
    clearPicks(tg);
    const v = lessonV5(u.micro_id!);
    return renderBuilderMessage(ctx, getUser(tg)!, `🧩 Собери: <b>${esc(v.builder.prompt_ru)}</b>`, v.builder.answer, "notes");
  }
  if (scope === "SI" && u.state === "NOTES") {
    const nu = transition(tg, { step: "si" });
    return renderSi(ctx, nu);
  }
  if (scope === "D" && (u.state === "NOTES" || u.state === "DRILL")) {
    const nu = transition(tg, { state: "DRILL", step: `dr:${n}` });
    return renderDrill(ctx, nu, n);
  }
  if (scope === "RD" && u.state === "REMEDIAL") {
    const [, micro] = (u.step ?? "").split(":");
    const nu = transition(tg, { step: `rd:${micro}:${n}` });
    return renderDrill(ctx, nu, n, micro);
  }
  if (scope === "REND" && u.state === "REMEDIAL") return finishRemedial(ctx, u);
  if (scope === "S" && (u.state === "DRILL" || u.state === "NOTES")) {
    const nu = transition(tg, { state: "SELF", step: "rp0" });
    return renderSelfTurn(ctx, nu, 0);
  }
  if (scope === "SA" && u.state === "SELF") {
    const idx = (u.step ?? "rp0") === "rp1" ? 1 : 0;
    const { turn } = selfTurn(u, idx as 0 | 1);
    const nu = transition(tg, { step: "sds" });
    return replyHtml(ctx, V(ctx, "self_show", { a_zh: esc(turn.a_zh), a_ru: esc(turn.a_ru) }), btnKb(nu, [["Дальше →", `q:SR:${idx}`]]));
  }
  if (scope === "SR" && u.state === "SELF") {
    const idx = n === 1 || (u.step ?? "") === "rp1" ? 1 : 0;
    if (idx === 0) { const nu = transition(tg, { step: "rp1" }); return renderSelfTurn(ctx, nu, 1); }
    const nu = transition(tg, { step: "sd" });
    return replyHtml(ctx, "Ок, идём дальше.", btnKb(nu, [["Итоги урока →", "q:SUM"]]));
  }
  if (scope === "SD" && u.state === "SELF") return advanceSelf(ctx, u);
  if (scope === "SUM" && (u.state === "SELF" || u.state === "SUMMARY")) {
    const nu = transition(tg, { state: "SUMMARY", step: "sum" });
    return renderSummary(ctx, nu);
  }
}

async function onBuilderReset(ctx: Context): Promise<void> {
  const tg = uid(ctx);
  const u = getUser(tg)!;
  const bc = currentBuilder(u);
  if (!bc) return;
  savePicks(tg, { key: bc.key, tokens: [] });
  const nu = getUser(tg)!;
  if (bc.kind === "notes") {
    const v = lessonV5(u.micro_id!);
    return editQ(ctx, `🧩 Собери: <b>${esc(v.builder.prompt_ru)}</b>\n\n${V(ctx, "builder")}`, builderKb(nu, bc.tokens, []));
  }
  if (bc.kind === "drill" || bc.kind === "rem") {
    const micro = bc.micro ?? u.micro_id!;
    const v = lessonV5(micro);
    const d = v.drill[bc.drillIdx!];
    return editQ(ctx, `${V(ctx, "drill_intro", { n: bc.drillIdx! + 1, prompt: esc(d.prompt_ru) })}\n\n${V(ctx, "builder")}`, builderKb(nu, bc.tokens, []));
  }
  return editQ(ctx, V(ctx, "builder"), builderKb(nu, bc.tokens, []));
}

async function onAnswer(ctx: Context, rest: string[]): Promise<void> {
  const [scope, item, optStr] = rest;
  const opt = parseInt(optStr ?? "0", 10);
  const tg = uid(ctx);
  const u = getUser(tg)!;

  if (scope === "WU") return onWarmupAnswer(ctx, opt);

  if (scope === "AT") {
    if (u.state !== "ADAPTIVE_TEST") return;
    return onAdaptiveAnswer(ctx, opt);
  }

  if (scope === "TC") {
    if (u.state !== "TEXT" || (u.step ?? "") !== "s1q") return;
    const v = lessonV5(u.micro_id!);
    const s1 = v.text.stage1;
    const ok = opt === s1.correct_index;
    const c = s1.options[s1.correct_index];
    logEvent(tg, `stage1_${ok ? "ok" : "wrong"}`);
    const nu = transition(tg, { step: "gq" });
    await editQ(ctx, V(ctx, ok ? "stage1_ok" : "stage1_wrong", { c }));
    return renderTextStep(ctx, nu);
  }

  if (scope === "TG") {
    if (u.state !== "TEXT" || (u.step ?? "") !== "gq") return;
    const v = lessonV5(u.micro_id!);
    const g = v.text.gist;
    const ok = opt === g.correct_index;
    const answer = g.options_ru[g.correct_index];
    const fb = ok ? V(ctx, "comp_ok") : V(ctx, "comp_wrong", { answer: esc(answer) });
    await editQ(ctx, fb);
    const nu = transition(tg, { step: "s2" });
    return renderTextStep(ctx, nu);
  }

  if (scope === "TD") {
    if (u.state !== "TEXT" || (u.step ?? "") !== "dq") return;
    const v = lessonV5(u.micro_id!);
    const gc = v.text;
    const q = gc.comprehension[0];
    const ok = opt === q.correct_index;
    const answer = q.options_ru[q.correct_index];
    const why = `в диалоге: «${esc(gc.dialogue.find((l) => l.ru === answer)?.zh ?? answer)}»`;
    await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(answer), why }));
    if (modeOf(tg, u.micro_id!) === "fast") {
      // fast: без WORDS/NOTES — сразу применение формы к смыслу (SI)
      const nu = transition(tg, { state: "NOTES", step: "si" });
      return renderSi(ctx, nu);
    }
    const nu = transition(tg, { step: "done" });
    await replyHtml(ctx, "К словам урока:", btnKb(nu, [["К словам →", "q:W:0"]]));
    return;
  }

  if (scope === "W") {
    if (u.state !== "WORDS" || !(u.step ?? "").startsWith("wm:")) return;
    const i = parseInt(item, 10);
    const m = microById(u.micro_id!)!;
    const tasks = wordTasks(m.id, m);
    const t = tasks[i];
    if (!t) return;
    const ok = opt === t.correct;
    if (!ok) srsAnswer(db, tg, "word", "w" + t.word[0], false, m.id);
    const why = t.format === "odd" ? "это значение не из урока" : `слово урока; в диалоге: «${t.word[0]}»`;
    const nu = getUser(tg)!;
    const more = i + 1 < tasks.length;
    const kb = more ? new InlineKeyboard().text("Дальше →", cb(nu, `q:WM:${i + 1}`)) : new InlineKeyboard().text("К правилу →", cb(nu, "q:N"));
    await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(wordFull(t.word)), why: esc(why) }), kb);
    return;
  }

  if (scope === "NT") {
    if (u.state !== "NOTES" || (u.step ?? "") !== "n") return;
    const v = lessonV5(u.micro_id!);
    const ok = opt === v.noticing.correct_index;
    const full = v.noticing.options_ru[opt];
    const why = shortWhy(v.grammar.explain);
    const nu = getUser(tg)!;
    let fb = V(ctx, ok ? "praise" : "wrong", { full: esc(full), why: esc(why) });
    if (v.grammar.contrast) {
      const c = v.grammar.contrast;
      fb += `\n\n${V(ctx, "rule_block", { zh: esc(v.grammar.zh), ru: esc(v.grammar.ru), formula: esc(v.grammar.formula), explain: esc(v.grammar.explain), ok_zh: esc(c.ok_zh), ok_ru: esc(c.ok_ru), bad_zh: esc(c.bad_zh), bad_ru: esc(c.bad_ru), freq_err: esc(v.grammar.freq_err_ru ?? "") })}`;
    }
    await editQ(ctx, fb,
      new InlineKeyboard().text("Соберу сам →", cb(nu, "q:NB")));
    return;
  }

  if (scope === "SI") {
    if (u.state !== "NOTES") return;
    const v = lessonV5(u.micro_id!);
    const ok = opt === v.si.correct_index;
    const full = v.si.options_ru[v.si.correct_index];
    const why = `форма ${v.si.target_form}: ${shortWhy(v.grammar.explain)}`;
    await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(full), why: esc(why) }));
    if (!ok && modeOf(tg, u.micro_id!) === "fast") return fastFailLesson(ctx, getUser(tg)!);
    const nu = transition(tg, { step: "sd" });
    await replyHtml(ctx, "Теперь подстановочная цепочка →", btnKb(nu, [["К упражнению →", "q:D:0"]]));
    return;
  }

  if (scope === "SF") {
    if (u.state !== "SRS_FREE") return;
    const st = parseSfStep(u.step ?? "");
    const idx = parseInt(item, 10);
    if (idx !== st.idx) return;
    const ref = st.refs[idx];
    if (!ref) return;
    const kind = kindOf(ref);
    const srsIt = getItem(db, tg, kind, ref);
    const prod = (srsIt?.interval_days ?? 0) >= 4;
    const wIdx = WORD_INDEX[ref];
    const o = kind === "word"
      ? (wIdx ? (prod ? wordOptionsZh(ref.slice(1)) : wordOptions(ref)) : bonusWordOptions(ref))
      : grammarOptions(ref);
    if (!o) return advanceSrs(ctx, u, true);
    const ok = opt === o.correct;
    srsAnswer(db, tg, kind, ref, ok, "SF");
    const full = kind === "word" ? (wIdx ? wordFull(wIdx) : o.opts[o.correct]) : o.opts[o.correct];
    let why = "повторение";
    if (kind === "grammar") { const micro = microOfRef(ref); const lv = micro && lessonV5(micro); if (lv) why = shortWhy(lv.grammar.explain); }
    await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(full), why: esc(why) }));
    return advanceSrs(ctx, getUser(tg)!, ok);
  }

  if (scope === "RN") {
    if (u.state !== "REMEDIAL") return;
    const micro = (u.step ?? "").split(":")[1];
    const v = lessonV5(micro);
    const ok = opt === v.noticing.correct_index;
    const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(v.noticing.options_ru[opt]), why: esc(shortWhy(v.grammar.explain)) });
    const nu = transition(tg, { step: `rsi:${micro}` });
    await editQ(ctx, fb);
    return renderSi(ctx, nu, micro);
  }

  if (scope === "RSI") {
    if (u.state !== "REMEDIAL") return;
    const micro = (u.step ?? "").split(":")[1];
    const v = lessonV5(micro);
    const ok = opt === v.si.correct_index;
    const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(v.si.options_ru[v.si.correct_index]), why: esc(`форма ${v.si.target_form}: ${shortWhy(v.grammar.explain)}`) });
    const nu = transition(tg, { step: `rd:${micro}:0` });
    await editQ(ctx, fb);
    return renderDrill(ctx, nu, 0, micro);
  }
}

// ---------- текст ----------
bot.on("message:text", async (ctx) => {
  const tg = uid(ctx);
  const text = (ctx.message.text ?? "").trim();
  await enqueue(tg, async () => {
    const u = ensureUser(tg);
    if (text === BTN.today) return handleToday(ctx);
    if (text === BTN.progress) return handleProgress(ctx);
    if (text === BTN.errors) return handleErrors(ctx);
    if (u.state === "ONBOARD_FREE") return handleFreeText(ctx, u, text);
    if (u.state === "SELF") return handleSelfSubmit(ctx, u, text);
    await replyHtml(ctx, V(ctx, "hint"), menu);
  });
});

// ---------- напоминания ----------
async function reminderTick(): Promise<void> {
  const now = new Date();
  const users = db.prepare("SELECT * FROM users WHERE reminders = 1 AND profile_json IS NOT NULL").all() as unknown as UserRow[];
  for (const u of users) {
    const due = dueItems(db, u.tg_id, 0).length;
    if (!shouldRemind({ reminders: u.reminders, level_start: u.level_start, goal: u.goal, last_reminder_date: u.last_reminder_date, last_active_date: u.last_active_date, tz_offset: u.tz_offset ?? 3 }, now, due)) continue;
    setUser(u.tg_id, { last_reminder_date: now.toISOString().slice(0, 10) });
    logEvent(u.tg_id, "reminder_sent");
    await enqueue(u.tg_id, async () => {
      await throttle();
      try {
        await bot.api.sendMessage(u.tg_id, vika("reminder", {}, u.tg_id, 0), {
          parse_mode: "HTML", reply_markup: rowKb(getUser(u.tg_id)!, [[BTN.today, "d:today"]]) as never,
        });
      } catch (e) { console.warn("reminder send failed:", (e as Error).message); }
    });
  }
}
setInterval(() => { reminderTick().catch((e) => console.error("reminder tick:", e)); }, 3_600_000);

// ---------- ошибки/остановка ----------
bot.catch((err) => {
  console.error("bot error:", err.error instanceof Error ? err.error.stack : err.error);
  const ctx = err.ctx;
  const tg = ctx.from?.id;
  if (tg) {
    enqueue(tg, async () => {
      try { await ctx.reply("Что-то пошло не так. Нажми 📅 Сегодня — продолжим с того же места.", { reply_markup: menu }); } catch { /* ignore */ }
    }).catch(() => {});
  }
});
for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.on(sig, () => {
    console.log(`Получен ${sig}, останавливаюсь…`);
    bot.stop().catch(() => {}).finally(() => { try { db.close(); } catch { /* ignore */ } process.exit(0); });
  });
}
bot.start({ onStart: (inst) => console.log(`${BOT_PROFILE.name} запущен как @${inst.username}`) });

export { reminderTick, parseCb, cb };
