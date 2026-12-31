// src/bot.ts — Вика: Telegram-бот HSK 1 (3.0). FSM v4: WARMUP→TEXT→WORDS→NOTES→DRILL→SELF→SUMMARY.
import "dotenv/config";
import { Bot, Context, InlineKeyboard, Keyboard } from "grammy";
import { db, logEvent, nowIso, todayIso } from "./db.js";
import { dueItems, answer as srsAnswer, addError, kindOf, getItem, seedAssumed, nextDue } from "./srs.js";
import { esc, hash, rotate, pickN } from "./ui.js";
import { sendAudio, keyOfDialogue, keyOf, keyOfVoice } from "./audio.js";
import {
  wordFull, wordOptions, wordOptionsZh, grammarOptions, placementOptions, wordMatchItems, isFunctionalWord,
} from "./options.js";
import { checkSelf } from "./selfcheck.js";
import { shouldRemind, localHour } from "./retention.js";
import { BOT_PROFILE, BTN, vika } from "./data/bot/copy.js";
import { microById, WORD_INDEX, GRAMMAR_INDEX, allowedUpTo, type W } from "./data/bot/curriculum.js";
import { CONTENT, GOALS, PLACEMENT_WORDS, PLACEMENT_SKIP, TONE_PY, TONE_ZH, type Goal } from "./data/bot/lessons_content.js";
import { lessonV4, type LessonV4, type GoalContent } from "./content.js";
import { lessonOrder } from "./order.js";
import {
  ensureUser, getUser, setUser, transition, firstIncomplete, markCompleted, uncompleteMicro,
  startLesson, progressStats, GOAL_LABEL, LESSON_STATES, LEGACY_LESSON_STATES, updateStreak,
  microOfRef, type UserRow,
} from "./fsm.js";

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error("BOT_TOKEN не задан в .env");
  process.exit(1);
}
const AI_SELF_ON = process.env.AI_SELF === "1";

const bot = new Bot(BOT_TOKEN);
const uid = (ctx: Context) => ctx.from!.id;
const mid = (ctx: Context) => ctx.message?.message_id ?? ctx.callbackQuery?.message?.message_id ?? 0;

const menu = new Keyboard().text(BTN.today).text(BTN.progress).text(BTN.errors);

// ---------- per-user очередь (mutex) + троттлинг ----------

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

// ---------- версия кнопок ----------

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

const V = (ctx: Context, key: string, vars: Record<string, string | number> = {}) =>
  vika(key, vars, uid(ctx), mid(ctx));

// ---------- аудио-уборка (только завершённые шаги старше текущего) ----------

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
  if (cur && cur.step !== step) {
    await cleanupAudios(ctx, tg, step);
    cur = undefined;
  }
  if (!cur) { cur = { step, items: [] }; audioByUser.set(tg, cur); }
  cur.items.push({ chatId: res.msg.chat.id, msgId: res.msg.message_id });
}
const stepKey = (u: UserRow): string => `${u.state ?? ""}:${u.step ?? ""}`;

const editQ = async (ctx: Context, text: string, markup?: InlineKeyboard): Promise<void> => {
  try {
    await ctx.editMessageText(text, { parse_mode: "HTML", reply_markup: markup });
  } catch (e) {
    const desc = (e as { description?: string })?.description ?? String(e);
    if (/message is not modified/i.test(desc)) return;
    await replyHtml(ctx, text, markup).catch(() => {});
  }
};

// ---------- пики builder'а в БД ----------

interface Picks { key: string; tokens: number[] }
function getPicks(u: UserRow): Picks {
  try {
    const p = JSON.parse(u.picks || "{}");
    if (typeof p?.key === "string" && Array.isArray(p.tokens)) return p as Picks;
  } catch { /* ignore */ }
  return { key: "", tokens: [] };
}
function savePicks(tg: number, p: Picks): void {
  setUser(tg, { picks: JSON.stringify(p) });
}
function clearPicks(tg: number): void {
  setUser(tg, { picks: "{}" });
}
function displayTokens(answer: string[], seed: string): string[] {
  return pickN(answer, answer.length, seed);
}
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

// ---------- ZERO-модуль / тоны ----------

function zeroSeq(tg: number): number[] {
  const base = [0, 1, 2, 3, hash(String(tg) + "e") % 4];
  return rotate(base, hash(String(tg) + "s") % 5);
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
  const prefix = p[0] === "tq" ? "tq" : "zq";
  return {
    prefix, i: parseInt(p[1] ?? "0", 10), score: parseInt(p[2] ?? "0", 10),
    tryN: parseInt(p[3] ?? "0", 10), fail: parseInt(p[4] ?? "0", 10),
  };
}

async function renderZero(ctx: Context, u: UserRow): Promise<void> {
  const st = u.step ?? "z0";
  if (st === "z0") {
    await cleanupAudios(ctx, u.tg_id, stepKey(u));
    await replyHtml(ctx, `${V(ctx, "zero")}\n\n${V(ctx, "zero_card")}`);
    const kb = new InlineKeyboard();
    for (let i = 0; i < TONE_ZH.length; i++) kb.text(`🔊 Тон ${i + 1}`, cb(u, `au:toneintro:${i}`));
    kb.row().text("Поехали", cb(u, "z:quiz:zq:0"));
    await replyHtml(ctx, "Послушай каждый тон, потом проверим на слух:", kb);
  } else if (st.startsWith("zq:") || st.startsWith("tq:")) {
    await renderToneQuestion(ctx, u);
  } else if (st === "zp") {
    await cleanupAudios(ctx, u.tg_id, stepKey(u));
    await replyHtml(ctx, V(ctx, "kb_note"));
    const nu = getUser(u.tg_id)!;
    await replyHtml(ctx, "Настроим позже или уже готово? Можно отвечать пиньинем.", btnKb(nu, [["Настрою позже", "z:done"]]));
  }
}

async function renderToneQuestion(ctx: Context, u: UserRow): Promise<void> {
  const st = u.step ?? "zq:0:0:0:0";
  const { prefix, i, score, tryN, fail } = parseToneStep(st);
  const seq = zeroSeq(u.tg_id);
  const text = `${V(ctx, "tone_test", { n: i + 1, total: seq.length })}`;
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  if (fail >= 2) {
    // визуальный режим после 2 неудачных аудио подряд
    const target = seq[i];
    const kb = optionsKb(u, TONE_PY, (o) => `t:${o}`);
    await replyHtml(ctx, V(ctx, "tone_visual", { zh: TONE_ZH[target] }), kb);
    return;
  }
  const res = await sendAudio(ctx, TONE_ZH[seq[i]], {
    fallbackText: `🔊 Аудио недоступно: слог «ма», вариант ${seq[i] + 1}`,
    caption: `🎧 ${text}`,
    replyMarkup: toneKb(u, true),
  });
  await trackAudio(ctx, u.tg_id, stepKey(u), res);
  if (!res.ok) {
    const nf = fail + 1;
    const nu = transition(u.tg_id, { step: `${prefix}:${i}:${score}:${tryN}:${nf}` });
    if (nf >= 2) {
      const target = seq[i];
      await replyHtml(ctx, V(ctx, "tone_visual", { zh: TONE_ZH[target] }), optionsKb(nu, TONE_PY, (o) => `t:${o}`));
    }
  }
}

async function onTone(ctx: Context, idxStr: string): Promise<void> {
  const u = getUser(uid(ctx))!;
  if (u.state !== "ZERO_MODULE") return;
  const st = u.step ?? "zq:0:0:0:0";
  const { prefix, i, score, tryN } = parseToneStep(st);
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
    const nu = transition(u.tg_id, { state: "ZERO_MODULE", step: "zp" });
    return renderZero(ctx, nu);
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

// ---------- онбординг ----------

async function showLevel(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx)) ?? ensureUser(uid(ctx));
  await replyHtml(ctx, V(ctx, "start"), rowKb(u, [["🐣 С нуля", "l:zero"], ["💪 Уже знаю базу", "l:base"]]));
}
async function showGoal(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx)) ?? ensureUser(uid(ctx));
  const k = new InlineKeyboard();
  k.text("✈️ Туризм", cb(u, "g:travel")).text("💼 Работа", cb(u, "g:work")).row();
  k.text("📚 Учёба", cb(u, "g:study")).text("🌱 Для себя", cb(u, "g:self")).row();
  await replyHtml(ctx, V(ctx, "goal"), k);
}

async function placementQuestion(ctx: Context, q: number): Promise<void> {
  const u = getUser(uid(ctx))!;
  const { opts, word } = placementOptions(q);
  const text = V(ctx, "placement_q", { zh: word[0], py: word[1], n: q + 1, total: PLACEMENT_WORDS.length });
  await replyHtml(ctx, text, optionsKb(u, opts, (o) => `a:PL:${q}:${o}`));
}

async function placementDone(ctx: Context, score: number): Promise<void> {
  const tg = uid(ctx);
  if (score >= 6) {
    for (const id of PLACEMENT_SKIP) markCompleted(tg, id);
    seedAssumed(db, tg, PLACEMENT_SKIP);
    setUser(tg, { level_start: "base" });
  } else {
    setUser(tg, { level_start: "base" });
  }
  const nu = transition(tg, { state: "ONBOARD_GOAL", step: null });
  await replyHtml(ctx, V(ctx, score >= 6 ? "placement_pass" : "placement_fail", { score }));
  await showGoal(ctx);
}

// ---------- WARMUP ----------

function pickWarmup(u: UserRow): string | null {
  const due = dueItems(db, u.tg_id, 1)[0];
  if (due) return `q:${due.kind === "grammar" ? "g" : "w"}:${due.ref_id}`;
  const ord = lessonOrder(u.goal ?? "self");
  const idx = ord.indexOf(u.micro_id ?? "");
  if (idx > 0) {
    const prev = microById(ord[idx - 1]);
    if (prev) {
      if (prev.grammar[0]) return `q:g:${prev.grammar[0].id}`;
      const w = prev.words[0];
      if (w) return `q:w:w${w[0]}`;
    }
  }
  if (u.level_start === "zero") {
    const seq = zeroSeq(u.tg_id);
    return `q:t:${seq[0]}`;
  }
  return null;
}

async function renderWarmup(ctx: Context, u: UserRow): Promise<void> {
  if ((u.step ?? "wu") === "wu") {
    const q = pickWarmup(u);
    if (!q) {
      await replyHtml(ctx, V(ctx, "warmup_none"));
      return goText(ctx, u);
    }
    await replyHtml(ctx, V(ctx, "warmup"));
    u = transition(u.tg_id, { step: q });
  }
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const st = u.step!;
  if (st.startsWith("q:t:")) {
    const toneIdx = parseInt(st.split(":")[2], 10);
    const res = await sendAudio(ctx, TONE_ZH[toneIdx], {
      fallbackText: `🔊 Разминка: слог «ма», вариант ${toneIdx + 1}`,
      caption: "🔁 Разминка: какой тон?",
      replyMarkup: toneKb(u, false),
    });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    return;
  }
  const [, k, ref] = st.split(":");
  const kind = k === "g" ? "grammar" : "word";
  const item = getItem(db, u.tg_id, kind, ref);
  const prod = (item?.interval_days ?? 0) >= 4;
  if (kind === "word") {
    const zh = ref.slice(1);
    const w = WORD_INDEX[ref];
    if (!w) return goText(ctx, u);
    if (prod) {
      const { opts } = wordOptionsZh(zh);
      await replyHtml(ctx, V(ctx, "q_word_zh", { ru: w[2] }), optionsKb(u, opts, (o) => `a:WU:${o}`));
    } else {
      const { opts } = wordOptions(ref);
      await replyHtml(ctx, V(ctx, "q_word", { zh: w[0], py: w[1] }), optionsKb(u, opts, (o) => `a:WU:${o}`));
    }
    return;
  }
  // grammar
  if (prod) {
    const micro = microOfRef(ref);
    const v = micro && lessonV4(micro);
    if (v) {
      clearPicks(u.tg_id);
      const nu = transition(u.tg_id, { step: `gb:${ref}` });
      return renderBuilderMessage(ctx, nu, v.builder.prompt_ru, v.builder.answer, `wu:${ref}`);
    }
  }
  const g = GRAMMAR_INDEX[ref];
  const { opts } = grammarOptions(ref);
  await replyHtml(ctx, V(ctx, "q_grammar", { g: esc(g?.formula ?? ref) }), optionsKb(u, opts, (o) => `a:WU:${o}`));
}

async function onWarmupAnswer(ctx: Context, opt: number): Promise<void> {
  const u = getUser(uid(ctx))!;
  if (u.state !== "WARMUP") return;
  const st = u.step ?? "";
  const [, k, ref] = st.split(":");
  const tg = u.tg_id;
  if (k === "t") {
    const seq = zeroSeq(tg);
    const ok = opt === seq[0];
    await replyHtml(ctx, ok ? "✅ Верно!" : `🙈 Это ${seq[0] + 1}-й тон.`);
    const nu = transition(tg, { step: "done" });
    return replyHtml(ctx, "К диалогу →", btnKb(nu, [["К диалогу →", "q:WT"]]));
  }
  const kind = k === "g" ? "grammar" : "word";
  const item = getItem(db, tg, kind, ref);
  const prod = (item?.interval_days ?? 0) >= 4;
  let ok: boolean;
  let full: string;
  if (kind === "word") {
    const { correct, opts } = prod ? wordOptionsZh(ref.slice(1)) : wordOptions(ref);
    ok = opt === correct;
    full = wordFull(WORD_INDEX[ref]);
  } else {
    const { correct, opts } = grammarOptions(ref);
    ok = opt === correct;
    full = opts[correct] ?? GRAMMAR_INDEX[ref]?.formula ?? ref;
  }
  srsAnswer(db, tg, kind, ref, ok, microOfRef(ref) ?? u.micro_id ?? "");
  if (!ok && item?.source === "assumed") {
    const micro = microOfRef(ref);
    if (micro) uncompleteMicro(tg, micro);
  }
  const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(full) });
  const extra = !ok && item?.source === "assumed" ? "\n<i>Это было из теста — урок вернётся в порядок.</i>" : "";
  const nu = transition(tg, { step: "done" });
  await replyHtml(ctx, fb + extra, btnKb(nu, [["К диалогу →", "q:WT"]]));
}

// ---------- TEXT ----------

async function goText(ctx: Context, u: UserRow): Promise<void> {
  const nu = transition(u.tg_id, { state: "TEXT", step: "t" });
  return renderText(ctx, nu);
}

function goalOf(u: UserRow): Goal {
  return (GOALS.includes(u.goal as Goal) ? u.goal : "self") as Goal;
}
function boldWords(zh: string, words: W[]): string {
  let out = esc(zh);
  for (const w of [...new Set(words.map((x) => x[0]))].sort((a, b) => b.length - a.length)) {
    out = out.split(esc(w)).join(`<b>${esc(w)}</b>`);
  }
  return out;
}
function dialogueHtml(v: LessonV4, gc: GoalContent, m: { words: W[] }): string {
  return gc.dialogue.map((l) => `<b>${l.speaker}:</b> ${boldWords(l.zh, m.words)}\n<code>${esc(l.py)}</code>\n${esc(l.ru)}`).join("\n\n");
}
function dialogueCaption(gc: GoalContent): string {
  return gc.dialogue.map((l) => `${l.speaker}: ${l.zh} (${l.py})`).join("\n").slice(0, 1000);
}

async function renderText(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV4(u.micro_id!);
  const m = microById(u.micro_id!)!;
  const gc = v.goals[goalOf(u)];
  const text = `${V(ctx, "text_situation", { situation: esc(gc.situation) })}\n\n${V(ctx, "text_intro")}\n\n${dialogueHtml(v, gc, m)}`;
  const kb = rowKb(u, [[BTN.again, "au:dlg"], [BTN.listened, "q:TC:0"]]);
  await replyHtml(ctx, text, kb);
  await sendDialogueAudio(ctx, u, v, gc);
}

async function sendDialogueAudio(ctx: Context, u: UserRow, v: LessonV4, gc: GoalContent): Promise<void> {
  const key = keyOfDialogue(v.id, goalOf(u));
  const res = await sendAudio(ctx, "", {
    key,
    caption: dialogueCaption(gc),
    fallbackText: `🔊 Аудио диалога недоступно (файл не найден). Текст диалога — выше.`,
  });
  await trackAudio(ctx, u.tg_id, stepKey(u), res);
}

async function renderComp(ctx: Context, u: UserRow, idx: number): Promise<void> {
  const v = lessonV4(u.micro_id!);
  const gc = v.goals[goalOf(u)];
  const qs = gc.comprehension;
  const q = qs[idx];
  if (!q) {
    const nu = transition(u.tg_id, { state: "WORDS", step: "w" });
    return renderWords(ctx, nu);
  }
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const text = V(ctx, "comp_q", { n: idx + 1, total: qs.length, q: esc(q.q_ru) });
  await replyHtml(ctx, text, optionsKb(u, q.options_ru, (o) => `a:TC:${idx}:${o}`));
}

// ---------- WORDS ----------

async function renderWords(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV4(u.micro_id!);
  const list = v.words.map((w) =>
    `<b>${esc(w.zh)}</b>  <code>${esc(w.py)}</code> — ${esc(w.ru)}\n<i>В диалоге: ${esc(w.anchor)}</i>`
  ).join("\n\n");
  const kb = new InlineKeyboard();
  v.words.forEach((w, i) => {
    kb.text(`🔊 ${w.zh}`, cb(u, `au:w:${i}`));
    if (i % 3 === 2 || i === v.words.length - 1) kb.row();
  });
  const items = wordMatchItems(microById(u.micro_id!)!);
  if (items.length) kb.text("Проверим →", cb(u, "q:WM:0"));
  else kb.text("К правилу →", cb(u, "q:N"));
  await replyHtml(ctx, `${V(ctx, "words_intro")}\n\n${list || "В этом уроке новых слов нет — повторяем изученные."}`, kb);
}

async function renderWordMatch(ctx: Context, u: UserRow, i: number): Promise<void> {
  const m = microById(u.micro_id!)!;
  const items = wordMatchItems(m);
  const w = items[i];
  if (!w) {
    const nu = transition(u.tg_id, { state: "NOTES", step: "n" });
    return renderNotes(ctx, nu);
  }
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const { opts } = wordOptions("w" + w[0]);
  const text = V(ctx, "wmatch", { zh: esc(w[0]), n: i + 1, total: items.length });
  await replyHtml(ctx, text, optionsKb(u, opts, (o) => `a:W:${i}:${o}`));
}

// ---------- NOTES ----------

async function renderNotes(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV4(u.micro_id!);
  const text = `${V(ctx, "notes_intro", { anchor: esc(v.ruleAnchor) })}\n\n` +
    `<b>${esc(v.grammar.ru)}</b>\n` +
    `Формула: <code>${esc(v.grammar.formula)}</code>\n\n${esc(v.grammar.explain)}`;
  await replyHtml(ctx, text, btnKb(u, [["Соберу сам →", "q:NB"]]));
}

async function renderBuilderMessage(ctx: Context, u: UserRow, prompt: string, answer: string[], key: string): Promise<void> {
  const display = displayTokens(answer, key);
  const picks = getPicks(u);
  const used = picks.key === key ? picks.tokens : [];
  const sel = used.map((i) => display[i]).filter(Boolean);
  const text = `${prompt}\n\n${V(ctx, "builder")}\n\nТвой вариант: ${sel.length ? `<b>${esc(sel.join(" "))}</b>` : "…"} <i>(${sel.length}/${answer.length})</i>`;
  await replyHtml(ctx, text, builderKb(u, display, used));
}

async function renderNotesBuilder(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV4(u.micro_id!);
  clearPicks(u.tg_id);
  const nu = getUser(u.tg_id)!;
  await renderBuilderMessage(ctx, nu, `🧩 Собери: <b>${esc(v.builder.prompt_ru)}</b>`, v.builder.answer, "notes");
}

async function renderNotesMcq(ctx: Context, u: UserRow): Promise<void> {
  const v = lessonV4(u.micro_id!);
  const { opts } = grammarOptions(v.grammar.id);
  await replyHtml(ctx, V(ctx, "mcq"), optionsKb(u, opts, (o) => `a:N:${o}`));
}

// ---------- DRILL ----------

async function renderDrill(ctx: Context, u: UserRow, i: number): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV4(u.micro_id!);
  const d = v.drill[i];
  if (!d) {
    const nu = transition(u.tg_id, { state: "SELF", step: "s" });
    return renderSelf(ctx, nu);
  }
  clearPicks(u.tg_id);
  const nu = getUser(u.tg_id)!;
  await renderBuilderMessage(ctx, nu, `${V(ctx, "drill_intro", { n: i + 1 })}\n<b>${esc(d.prompt_ru)}</b>`, d.answer, `drill:${i}`);
}

// ---------- SELF ----------

async function renderSelf(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV4(u.micro_id!);
  const text = `${V(ctx, "self")}\n\n<b>${esc(v.self.q_ru)}</b>\n<code>${esc(v.self.q_zh)}</code>\n\n<i>${V(ctx, "self_hint")}</i>`;
  await replyHtml(ctx, text, rowKb(u, [[BTN.show_answer, "q:SA"], [BTN.dont_know, "q:SD"]]));
}

async function handleSelfSubmit(ctx: Context, u: UserRow, text: string): Promise<void> {
  if ((u.step ?? "") !== "s") {
    await replyHtml(ctx, V(ctx, "hint"), menu);
    return;
  }
  const v = lessonV4(u.micro_id!);
  const m = microById(u.micro_id!)!;
  const known = new Set(allowedUpTo(m.id).words.map((w) => w.zh));
  const res = await checkSelf(text, v.self, v.grammar, known, {
    enabled: AI_SELF_ON,
    credentials: process.env.GIGACHAT_CREDENTIALS,
  });
  logEvent(u.tg_id, "self_submitted");
  logEvent(u.tg_id, `ai_self_verdict:${res.ai ?? "off"}`);
  const nu = transition(u.tg_id, { step: "sd" });
  if (res.accepted) {
    const show = res.showZh ?? v.self.a_zh;
    let fb = V(ctx, "self_ok", { show: esc(show), ru: esc(v.self.a_ru) });
    if (res.level === 4) fb += "\n<i>Имя/своё слово — приняла без штрафа.</i>";
    if (res.level === 3) fb += "\n<i>Пиньинь поняла — вот иероглифы.</i>";
    if (res.hint_ru) fb += `\n${esc(res.hint_ru)}`;
    await replyHtml(ctx, fb, btnKb(nu, [["Итоги урока →", "q:SUM"]]));
  } else {
    srsAnswer(db, u.tg_id, "grammar", v.grammar.id, false, m.id);
    let fb = V(ctx, "self_unknown", { a_zh: esc(v.self.a_zh), a_ru: esc(v.self.a_ru) });
    if (res.hint_ru) fb += `\n${esc(res.hint_ru)}`;
    await replyHtml(ctx, fb, btnKb(nu, [["Итоги урока →", "q:SUM"]]));
  }
}

// ---------- SUMMARY ----------

async function renderSummary(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const v = lessonV4(u.micro_id!);
  const m = microById(u.micro_id!)!;
  const wasDone = (db.prepare("SELECT 1 FROM progress WHERE tg_id = ? AND micro_id = ?").get(u.tg_id, m.id));
  if (!wasDone) {
    markCompleted(u.tg_id, m.id);
    logEvent(u.tg_id, "lesson_completed");
    logEvent(u.tg_id, "day_active");
  }
  const streak = updateStreak(u.tg_id);
  const next = firstIncomplete(u.tg_id, u.goal ?? "self");
  const words = m.words.length;
  const nu = transition(u.tg_id, { state: "PROGRESS", micro_id: null, step: null, picks: "{}" });
  await replyHtml(ctx, V(ctx, "summary", { can_do: esc(v.title_ru), streak, words }));
  if (next) {
    const nm = microById(next);
    await replyHtml(ctx, V(ctx, "lesson_done", { next: esc(nm?.title_ru ?? next) }),
      rowKb(nu, [[BTN.new_lesson, "n:next"], [BTN.errors, "e:go"]]));
  } else {
    await replyHtml(ctx, V(ctx, "all_done"), rowKb(nu, [[BTN.errors, "e:go"], [BTN.today, "d:today"]]));
  }
}

// ---------- SRS_FREE ----------

function parseSfStep(step: string): { idx: number; score: number; mode: number; refs: string[] } {
  const m = step.match(/^sf:(\d+):(\d+):(\d+)\|(.*)$/);
  if (!m) return { idx: 0, score: 0, mode: 0, refs: [] };
  return { idx: parseInt(m[1], 10), score: parseInt(m[2], 10), mode: parseInt(m[3], 10), refs: m[4].split(",").filter(Boolean) };
}

async function handleErrors(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx))!;
  const due = dueItems(db, u.tg_id, 0);
  if (due.length === 0) {
    const nd = nextDue(db, u.tg_id);
    const hours = nd ? Math.max(1, Math.round((nd.getTime() - Date.now()) / 3_600_000)) : 24;
    await replyHtml(ctx, V(ctx, "errors_empty", { hours }), rowKb(u, [[BTN.new_lesson, "n:next"], [BTN.today, "d:today"]]));
    return;
  }
  const refs = due.slice(0, 10).map((d) => d.ref_id);
  const nu = transition(u.tg_id, { state: "SRS_FREE", step: `sf:0:0:0|${refs.join(",")}` });
  await replyHtml(ctx, V(ctx, "srs_free", { n: refs.length }));
  await renderSrs(ctx, nu);
}

async function renderSrs(ctx: Context, u: UserRow): Promise<void> {
  await cleanupAudios(ctx, u.tg_id, stepKey(u));
  const { idx, score, refs } = parseSfStep(u.step ?? "");
  const ref = refs[idx];
  if (!ref) return finishSrs(ctx, u, score, refs.length);
  const kind = kindOf(ref);
  const item = getItem(db, u.tg_id, kind, ref);
  const prod = (item?.interval_days ?? 0) >= 4;
  const head = (q: string) => V(ctx, "srs_question", { n: idx + 1, total: refs.length, q });
  if (kind === "word") {
    const w = WORD_INDEX[ref];
    if (!w) return advanceSrs(ctx, u, true);
    if (prod) {
      const { opts } = wordOptionsZh(ref.slice(1));
      await replyHtml(ctx, head(V(ctx, "q_word_zh", { ru: esc(w[2]) })), optionsKb(u, opts, (o) => `a:SF:${idx}:${o}`));
    } else {
      const { opts } = wordOptions(ref);
      await replyHtml(ctx, head(V(ctx, "q_word", { zh: esc(w[0]), py: esc(w[1]) })), optionsKb(u, opts, (o) => `a:SF:${idx}:${o}`));
    }
    return;
  }
  if (prod) {
    const micro = microOfRef(ref);
    const v = micro && lessonV4(micro);
    if (v) {
      clearPicks(u.tg_id);
      return renderBuilderMessage(ctx, getUser(u.tg_id)!, head(`🧩 ${esc(v.builder.prompt_ru)}`), v.builder.answer, `sf:${ref}`);
    }
  }
  const { opts } = grammarOptions(ref);
  await replyHtml(ctx, head(V(ctx, "q_grammar", { g: esc(GRAMMAR_INDEX[ref]?.formula ?? ref) })), optionsKb(u, opts, (o) => `a:SF:${idx}:${o}`));
}

async function advanceSrs(ctx: Context, u: UserRow, ok: boolean, explicitScore?: number): Promise<void> {
  const st = parseSfStep(u.step ?? "");
  const ref = st.refs[st.idx];
  const kind = kindOf(ref);
  const nscore = (explicitScore ?? st.score) + (ok ? 1 : 0);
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

// ---------- builder callbacks ----------

interface BuilderCtx {
  key: string; answer: string[]; tokens: string[]; kind: "notes" | "drill" | "warmup" | "srs"; ref?: string; drillIdx?: number;
}
function currentBuilder(u: UserRow): BuilderCtx | null {
  const v = lessonV4(u.micro_id!);
  if (u.state === "NOTES" && u.step === "nb") {
    return { key: "notes", answer: v.builder.answer, tokens: displayTokens(v.builder.answer, "notes"), kind: "notes" };
  }
  if (u.state === "DRILL" && (u.step ?? "").startsWith("dr:")) {
    const i = parseInt((u.step ?? "dr:0").split(":")[1], 10);
    const d = v.drill[i];
    if (!d) return null;
    return { key: `drill:${i}`, answer: d.answer, tokens: displayTokens(d.answer, `drill:${i}`), kind: "drill", drillIdx: i };
  }
  if (u.state === "WARMUP" && (u.step ?? "").startsWith("gb:")) {
    const ref = (u.step ?? "gb:").split(":")[1];
    const micro = microOfRef(ref);
    const lv = micro && lessonV4(micro);
    if (!lv) return null;
    return { key: `wu:${ref}`, answer: lv.builder.answer, tokens: displayTokens(lv.builder.answer, `wu:${ref}`), kind: "warmup", ref };
  }
  if (u.state === "SRS_FREE") {
    const st = parseSfStep(u.step ?? "");
    const ref = st.refs[st.idx];
    if (!ref || kindOf(ref) !== "grammar") return null;
    const micro = microOfRef(ref);
    const lv = micro && lessonV4(micro);
    if (!lv) return null;
    return { key: `sf:${ref}`, answer: lv.builder.answer, tokens: displayTokens(lv.builder.answer, `sf:${ref}`), kind: "srs", ref };
  }
  return null;
}

async function onBuilderToken(ctx: Context, iStr: string, _kStr: string): Promise<void> {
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
    await editQ(ctx,
      `${bc.kind === "notes" ? `🧩 Собери: <b>${esc(lessonV4(u.micro_id!).builder.prompt_ru)}</b>` : "🧩 Собери фразу"}\n\nТвой вариант: <b>${esc(sel.join(" "))}</b> <i>(${sel.length}/${bc.answer.length})</i>`,
      builderKb(nu, bc.tokens, picks.tokens));
    return;
  }
  savePicks(u.tg_id, { key: "", tokens: [] });
  const ok = sel.every((t, i) => t === bc.answer[i]);
  const full = bc.answer.join(" ");
  const fb = V(ctx, ok ? "praise" : "wrong", { full: esc(full) });
  const v = lessonV4(u.micro_id!);
  if (bc.kind === "notes") {
    if (!ok) srsAnswer(db, u.tg_id, "grammar", v.grammar.id, false, u.micro_id!);
    const nu = transition(u.tg_id, { step: "nm" });
    await editQ(ctx, fb);
    const { opts } = grammarOptions(v.grammar.id);
    await replyHtml(ctx, V(ctx, "mcq"), optionsKb(nu, opts, (o) => `a:N:${o}`));
  } else if (bc.kind === "drill") {
    const d = v.drill[bc.drillIdx!];
    if (!ok) srsAnswer(db, u.tg_id, "grammar", d.g, false, u.micro_id!);
    const nu = getUser(u.tg_id)!;
    await editQ(ctx, fb);
    const nextCode = bc.drillIdx! + 1 < 3 ? `q:D:${bc.drillIdx! + 1}` : "q:S";
    const nextLabel = bc.drillIdx! + 1 < 3 ? "Дальше →" : "Про себя →";
    await replyHtml(ctx, `Шаг ${bc.drillIdx! + 1}/3 готов.`, btnKb(nu, [[nextLabel, nextCode]]));
  } else if (bc.kind === "warmup") {
    const ref = bc.ref!;
    srsAnswer(db, u.tg_id, "grammar", ref, ok, microOfRef(ref) ?? u.micro_id ?? "");
    const nu = transition(u.tg_id, { step: "done" });
    await editQ(ctx, fb);
    await replyHtml(ctx, "Готово.", btnKb(nu, [["К диалогу →", "q:WT"]]));
  } else if (bc.kind === "srs") {
    const ref = bc.ref!;
    srsAnswer(db, u.tg_id, "grammar", ref, ok, "SF");
    await editQ(ctx, fb);
    return advanceSrs(ctx, getUser(u.tg_id)!, ok, parseSfStep(u.step ?? "").score);
  }
}

// ---------- /today, /progress, /start ----------

async function handleToday(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx)) ?? ensureUser(uid(ctx));
  if (!u.level_start) { setUser(u.tg_id, { state: "ONBOARD_LEVEL" }); return showLevel(ctx); }
  if (!u.goal) { setUser(u.tg_id, { state: "ONBOARD_GOAL" }); return showGoal(ctx); }
  if (u.state && LEGACY_LESSON_STATES.has(u.state)) {
    const micro = (u.micro_id && microById(u.micro_id)) ? u.micro_id : firstIncomplete(u.tg_id, u.goal);
    if (micro) {
      const nu = transition(u.tg_id, { state: "WARMUP", micro_id: micro, step: "wu", picks: "{}" });
      await replyHtml(ctx, "🔁 Продолжаем с разминки.");
      return renderStep(ctx, nu);
    }
  }
  if (u.state && (LESSON_STATES.includes(u.state as never) || u.state === "SRS_FREE")) {
    await replyHtml(ctx, V(ctx, "today"));
    return renderStep(ctx, getUser(u.tg_id)!);
  }
  const due = dueItems(db, u.tg_id, 0).length;
  const next = firstIncomplete(u.tg_id, u.goal);
  if (!next && due === 0) {
    const already = u.plan_date === todayIso();
    if (!already) setUser(u.tg_id, { plan_date: todayIso() });
    await replyHtml(ctx, already ? V(ctx, "menu") : V(ctx, "plan_done"), menu);
    return;
  }
  await replyHtml(ctx, V(ctx, "plan", { due }));
  if (due > 0) {
    await replyHtml(ctx, V(ctx, "menu"), rowKb(u, [[BTN.errors, "e:go"], [BTN.new_lesson, "n:next"]]));
    return;
  }
  if (next) {
    await replyHtml(ctx, V(ctx, "first_lesson"));
    logEvent(u.tg_id, "lesson_started");
    startLesson(u.tg_id, next);
    return renderStep(ctx, getUser(u.tg_id)!);
  }
}

async function handleProgress(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx))!;
  const st = progressStats(u.tg_id);
  const weak = st.topWeak.slice(0, 3);
  const body =
    `📊 Уроки: ${st.micros}/${st.micros_total} (тем ${st.parents}/${st.parents_total})\n` +
    `Слова: ${st.words}/${st.words_total}\n` +
    `Точность: ${st.accuracy}%\n` +
    `🔥 Серия: ${st.streak} дн.\n` +
    `Зона роста: ${weak.length ? esc(weak[0].label) : "нет — отлично"}` +
    (weak.length ? "\n\nТоп слабых мест:\n" + weak.map((w) => "• " + esc(w.label)).join("\n") : "");
  await replyHtml(ctx, body, rowKb(u, [[BTN.errors, "e:go"], [BTN.new_lesson, "n:next"]]));
}

async function handleReset(ctx: Context): Promise<void> {
  const u = getUser(uid(ctx))!;
  await replyHtml(ctx, V(ctx, "reset_confirm"),
    rowKb(u, [[BTN.reset_yes, "reset:yes"], [BTN.reset_no, "reset:no"]]));
}

async function doReset(ctx: Context): Promise<void> {
  const tg = uid(ctx);
  db.prepare("DELETE FROM progress WHERE tg_id = ?").run(tg);
  db.prepare("DELETE FROM srs_items WHERE tg_id = ?").run(tg);
  db.prepare("DELETE FROM answers_log WHERE tg_id = ?").run(tg);
  transition(tg, {
    level_start: null, goal: null, state: "ONBOARD_LEVEL", micro_id: null, step: null,
    picks: "{}", streak: 0, last_active_date: null, tones_weak: 0, layout_shown: 0, plan_date: null,
  });
  await replyHtml(ctx, V(ctx, "reset_done"));
  return showLevel(ctx);
}

// ---------- renderStep ----------

async function renderStep(ctx: Context, u: UserRow): Promise<void> {
  const st = u.state;
  const step = u.step ?? "";
  switch (st) {
    case "ONBOARD_LEVEL": return showLevel(ctx);
    case "ONBOARD_GOAL": return showGoal(ctx);
    case "PLACEMENT": {
      const q = parseInt((step || "p:0:0").split(":")[1] ?? "0", 10);
      return placementQuestion(ctx, q);
    }
    case "ZERO_MODULE": return renderZero(ctx, u);
    case "WARMUP": return renderWarmup(ctx, u);
    case "TEXT":
      if (step.startsWith("tc:")) return renderComp(ctx, u, parseInt(step.split(":")[1] ?? "0", 10));
      return renderText(ctx, u);
    case "WORDS":
      if (step.startsWith("wm:")) return renderWordMatch(ctx, u, parseInt(step.split(":")[1] ?? "0", 10));
      return renderWords(ctx, u);
    case "NOTES":
      if (step === "nb") return renderNotesBuilder(ctx, u);
      if (step === "nm") return renderNotesMcq(ctx, u);
      return renderNotes(ctx, u);
    case "DRILL": {
      const i = parseInt((step || "dr:0").split(":")[1] ?? "0", 10);
      if (getPicks(u).key === `drill:${i}`) {
        const v = lessonV4(u.micro_id!);
        return renderBuilderMessage(ctx, u, `${V(ctx, "drill_intro", { n: i + 1 })}\n<b>${esc(v.drill[i].prompt_ru)}</b>`, v.drill[i].answer, `drill:${i}`);
      }
      return renderDrill(ctx, u, i);
    }
    case "SELF": return renderSelf(ctx, u);
    case "SUMMARY": return renderSummary(ctx, u);
    case "SRS_FREE": return renderSrs(ctx, u);
    default: {
      if (!u.level_start) return showLevel(ctx);
      if (!u.goal) return showGoal(ctx);
      const next = firstIncomplete(u.tg_id, u.goal);
      if (next) {
        logEvent(u.tg_id, "lesson_started");
        startLesson(u.tg_id, next);
        return renderStep(ctx, getUser(u.tg_id)!);
      }
      return replyHtml(ctx, `${BOT_PROFILE.name}\n\n${V(ctx, "menu")}`, menu);
    }
  }
}

// ---------- обработчики команд ----------

bot.command("start", async (ctx) => {
  const tg = uid(ctx);
  await enqueue(tg, async () => {
    const u = ensureUser(tg);
    if (!u.level_start) { setUser(tg, { state: "ONBOARD_LEVEL" }); return showLevel(ctx); }
    if (!u.goal) { setUser(tg, { state: "ONBOARD_GOAL" }); return showGoal(ctx); }
    if (u.state && LEGACY_LESSON_STATES.has(u.state)) {
      const micro = (u.micro_id && microById(u.micro_id)) ? u.micro_id : firstIncomplete(tg, u.goal);
      if (micro) {
        const nu = transition(tg, { state: "WARMUP", micro_id: micro, step: "wu", picks: "{}" });
        return renderStep(ctx, nu);
      }
    }
    if (u.state && (LESSON_STATES.includes(u.state as never) || u.state === "SRS_FREE")) {
      return renderStep(ctx, u);
    }
    await replyHtml(ctx, `${BOT_PROFILE.name}\n\n${BOT_PROFILE.description}`, menu);
    await replyHtml(ctx, V(ctx, "menu"));
  });
});
bot.command("today", (ctx) => enqueue(uid(ctx), () => handleToday(ctx)));
bot.command("progress", (ctx) => enqueue(uid(ctx), () => handleProgress(ctx)));
bot.command("errors", (ctx) => enqueue(uid(ctx), () => handleErrors(ctx)));
bot.command("goal", (ctx) => enqueue(uid(ctx), async () => {
  await replyHtml(ctx, "Новая цель — порядок тем пересоберу:");
  await showGoal(ctx);
}));
bot.command("help", (ctx) => enqueue(uid(ctx), async () => {
  await replyHtml(ctx, V(ctx, "help"), menu);
}));
bot.command("tones", (ctx) => enqueue(uid(ctx), async () => {
  const nu = transition(uid(ctx), { state: "ZERO_MODULE", step: "tq:0:0:0:0" });
  await replyHtml(ctx, "🎧 Быстрая тренировка тонов: 5 вопросов.");
  return renderToneQuestion(ctx, nu);
}));
bot.command("notifications", (ctx) => enqueue(uid(ctx), async () => {
  const arg = (ctx.message?.text ?? "").split(/\s+/)[1]?.toLowerCase();
  const u = ensureUser(uid(ctx));
  if (arg === "on" || arg === "off") {
    setUser(u.tg_id, { reminders: arg === "on" ? 1 : 0 });
    await replyHtml(ctx, arg === "on" ? "🔔 Напоминания включены." : "🔕 Напоминания выключены.", menu);
  } else {
    await replyHtml(ctx, `Напоминания сейчас: ${u.reminders ? "включены" : "выключены"}. Используй /notifications on или /notifications off.`, menu);
  }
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
    try {
      await handleCallback(ctx, u, payload);
    } catch (e) {
      console.error("callback error:", e);
    } finally {
      await ctx.answerCallbackQuery().catch(() => {});
    }
  });
});

async function handleCallback(ctx: Context, u0: UserRow, data: string): Promise<void> {
  const [head, ...rest] = data.split(":");
  const tg = u0.tg_id;
  const u = getUser(tg)!;
  switch (head) {
    case "n": return onNext(ctx);
    case "e":
      if (rest[0] === "more") return handleErrors(ctx);
      return handleErrors(ctx);
    case "g": return onGoal(ctx, rest[0] ?? "");
    case "l": return onLevel(ctx, rest[0] ?? "");
    case "t": return onTone(ctx, rest[0] ?? "0");
    case "z": return onZeroCb(ctx, rest);
    case "a": return onAnswer(ctx, rest);
    case "q": return onQuizNext(ctx, rest);
    case "bi": return onBuilderToken(ctx, rest[0] ?? "", rest[1] ?? "");
    case "br": return onBuilderReset(ctx);
    case "au": return onAudioCb(ctx, rest);
    case "d": if (rest[0] === "today") return handleToday(ctx); return;
    case "reset": return rest[0] === "yes" ? doReset(ctx) : handleToday(ctx);
  }
}

async function onAudioCb(ctx: Context, rest: string[]): Promise<void> {
  const u = getUser(uid(ctx))!;
  const kind = rest[0];
  if (kind === "dlg" && u.state === "TEXT") {
    const v = lessonV4(u.micro_id!);
    const gc = v.goals[goalOf(u)];
    return sendDialogueAudio(ctx, u, v, gc);
  }
  if (kind === "w" && u.state === "WORDS") {
    const v = lessonV4(u.micro_id!);
    const idx = parseInt(rest[1] ?? "0", 10);
    const w = v.words[idx];
    if (!w) return;
    const res = await sendAudio(ctx, w.zh, {
      caption: `<b>${esc(w.zh)}</b> <code>${esc(w.py)}</code> — ${esc(w.ru)}`,
      fallbackText: `🔊 ${esc(w.zh)} (<code>${esc(w.py)}</code>) — ${esc(w.ru)}`,
    });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    return;
  }
  if (kind === "toneintro") {
    const idx = parseInt(rest[1] ?? "0", 10);
    const res = await sendAudio(ctx, TONE_ZH[idx] ?? TONE_ZH[0], {
      caption: `Слог «ма», тон ${idx + 1} (${TONE_PY[idx] ?? ""})`,
      fallbackText: `🔊 Слог «ма», тон ${idx + 1} (${TONE_PY[idx] ?? ""})`,
    });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
    return;
  }
  if (kind === "tone") {
    const st = u.step ?? "zq:0:0:0:0";
    const { prefix, i, score, tryN } = parseToneStep(st);
    const seq = zeroSeq(u.tg_id);
    const text = V(ctx, "tone_test", { n: i + 1, total: seq.length });
    const res = await sendAudio(ctx, TONE_ZH[seq[i]], {
      caption: `🎧 ${text}`,
      fallbackText: `🔊 Аудио недоступно: слог «ма», вариант ${seq[i] + 1}`,
      replyMarkup: toneKb(getUser(u.tg_id)!, true),
    });
    await trackAudio(ctx, u.tg_id, stepKey(u), res);
  }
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
    if (prefix === "tq") {
      transition(tg, { state: "PROGRESS", step: null });
      return replyHtml(ctx, V(ctx, "menu"), menu);
    }
    const nu = transition(tg, { state: "ZERO_MODULE", step: "zp" });
    return renderZero(ctx, nu);
  }
  if (action === "done") {
    const nu = transition(tg, { state: "ONBOARD_GOAL", step: null });
    return showGoal(ctx);
  }
}

async function onNext(ctx: Context): Promise<void> {
  const tg = uid(ctx);
  const u = getUser(tg)!;
  if (u.state === "SRS_FREE") {
    const nu = transition(tg, { state: "PROGRESS", step: null });
    return replyHtml(ctx, V(ctx, "menu"), menu);
  }
  const next = firstIncomplete(tg, u.goal ?? "self");
  if (next) {
    await replyHtml(ctx, V(ctx, "first_lesson"));
    logEvent(tg, "lesson_started");
    startLesson(tg, next);
    return renderStep(ctx, getUser(tg)!);
  }
  await replyHtml(ctx, V(ctx, "all_done"), menu);
}

async function onLevel(ctx: Context, level: string): Promise<void> {
  const tg = uid(ctx);
  if (level === "zero") {
    const nu = transition(tg, { level_start: "zero", state: "ZERO_MODULE", step: "z0" });
    return renderZero(ctx, nu);
  }
  if (level === "base") {
    const nu = transition(tg, { level_start: "base", state: "PLACEMENT", step: "p:0:0" });
    await replyHtml(ctx, V(ctx, "placement"));
    return placementQuestion(ctx, 0);
  }
}

async function onGoal(ctx: Context, goal: string): Promise<void> {
  const tg = uid(ctx);
  if (!GOALS.includes(goal as Goal)) return;
  const u = transition(tg, { goal });
  await replyHtml(ctx, V(ctx, "goal_change", { goal: GOAL_LABEL[goal] ?? goal }));
  if (!u.level_start) return;
  if (u.state === "ONBOARD_GOAL" || !u.state) {
    const next = firstIncomplete(tg, goal);
    if (next) {
      await replyHtml(ctx, V(ctx, "first_lesson"));
      logEvent(tg, "lesson_started");
      startLesson(tg, next);
      return renderStep(ctx, getUser(tg)!);
    }
    return replyHtml(ctx, V(ctx, "all_done"), menu);
  }
  if (LESSON_STATES.includes(u.state as never)) return renderStep(ctx, u);
  return replyHtml(ctx, V(ctx, "menu"), menu);
}

async function onQuizNext(ctx: Context, rest: string[]): Promise<void> {
  const tg = uid(ctx);
  const scope = rest[0] ?? "";
  const arg = rest[1] ?? "0";
  const n = parseInt(arg, 10);
  const u = getUser(tg)!;
  if (scope === "TC" && u.state === "TEXT") {
    const nu = transition(tg, { step: `tc:${n}` });
    return renderComp(ctx, nu, n);
  }
  if (scope === "WT" && u.state === "WARMUP") return goText(ctx, u);
  if (scope === "PL" && u.state === "PLACEMENT") return placementQuestion(ctx, n);
  if (scope === "WM" && u.state === "WORDS") {
    const items = wordMatchItems(microById(u.micro_id!)!);
    if (n < items.length) {
      const nu = transition(tg, { step: `wm:${n}` });
      return renderWordMatch(ctx, nu, n);
    }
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
    return renderNotesBuilder(ctx, nu);
  }
  if (scope === "D" && (u.state === "NOTES" || u.state === "DRILL")) {
    const i = n;
    const nu = transition(tg, { state: "DRILL", step: `dr:${i}` });
    return renderDrill(ctx, nu, i);
  }
  if (scope === "S" && (u.state === "DRILL" || u.state === "NOTES")) {
    const nu = transition(tg, { state: "SELF", step: "s" });
    if (!nu.layout_shown) {
      setUser(tg, { layout_shown: 1 });
      await replyHtml(ctx, V(ctx, "kb_note"));
    }
    return renderSelf(ctx, getUser(tg)!);
  }
  if (scope === "SA" && u.state === "SELF") {
    const v = lessonV4(u.micro_id!);
    const nu = transition(tg, { step: "sd" });
    return replyHtml(ctx, V(ctx, "self_show", { a_zh: esc(v.self.a_zh), a_ru: esc(v.self.a_ru) }),
      btnKb(nu, [["Итоги урока →", "q:SUM"]]));
  }
  if (scope === "SD" && u.state === "SELF") {
    const nu = transition(tg, { state: "SUMMARY", step: "sum" });
    return renderSummary(ctx, nu);
  }
  if (scope === "SUM" && u.state === "SELF") {
    const nu = transition(tg, { state: "SUMMARY", step: "sum" });
    return renderSummary(ctx, nu);
  }
  if (scope === "SUM" && u.state === "SUMMARY") return renderSummary(ctx, u);
}

async function onBuilderReset(ctx: Context): Promise<void> {
  const tg = uid(ctx);
  const u = getUser(tg)!;
  const bc = currentBuilder(u);
  if (!bc) return;
  savePicks(tg, { key: bc.key, tokens: [] });
  const nu = getUser(tg)!;
  if (bc.kind === "notes") {
    return editQ(ctx, `🧩 Собери: <b>${esc(lessonV4(u.micro_id!).builder.prompt_ru)}</b>\n\n${V(ctx, "builder")}`, builderKb(nu, bc.tokens, []));
  }
  if (bc.kind === "drill") {
    const v = lessonV4(u.micro_id!);
    const d = v.drill[bc.drillIdx!];
    return editQ(ctx, `${V(ctx, "drill_intro", { n: bc.drillIdx! + 1 })}\n<b>${esc(d.prompt_ru)}</b>\n\n${V(ctx, "builder")}`, builderKb(nu, bc.tokens, []));
  }
  return editQ(ctx, `${V(ctx, "builder")}`, builderKb(nu, bc.tokens, []));
}

async function onAnswer(ctx: Context, rest: string[]): Promise<void> {
  const [scope, item, optStr] = rest;
  const opt = parseInt(optStr ?? "0", 10);
  const tg = uid(ctx);
  const u = getUser(tg)!;

  if (scope === "WU") return onWarmupAnswer(ctx, opt);

  if (scope === "PL") {
    const q = parseInt(item, 10);
    if (u.state !== "PLACEMENT") return;
    const { correct, word } = placementOptions(q);
    const ok = opt === correct;
    const stParts = (u.step ?? "p:0:0").split(":");
    const score = parseInt(stParts[2] ?? "0", 10) + (ok ? 1 : 0);
    const full = wordFull(word);
    if (q + 1 < PLACEMENT_WORDS.length) {
      const nu = transition(tg, { step: `p:${q + 1}:${score}` });
      await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(full) }),
        new InlineKeyboard().text("Идём дальше →", cb(nu, `q:PL:${q + 1}`)));
    } else {
      await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(full) }));
      await placementDone(ctx, score);
    }
    return;
  }

  if (scope === "TC") {
    if (u.state !== "TEXT" || !(u.step ?? "").startsWith("tc:")) return;
    const idx = parseInt(item, 10);
    const v = lessonV4(u.micro_id!);
    const gc = v.goals[goalOf(u)];
    const q = gc.comprehension[idx];
    if (!q) return;
    const ok = opt === q.correct_index;
    const answer = q.options_ru[q.correct_index];
    const fb = ok ? V(ctx, "comp_ok") : V(ctx, "comp_wrong", { answer: esc(answer) });
    const more = idx + 1 < gc.comprehension.length;
    const nu = getUser(tg)!;
    const kb = more
      ? new InlineKeyboard().text("Дальше →", cb(nu, `q:TC:${idx + 1}`))
      : new InlineKeyboard().text("К словам →", cb(nu, "q:W:0"));
    await editQ(ctx, fb, kb);
    return;
  }

  if (scope === "W") {
    if (u.state !== "WORDS" || !(u.step ?? "").startsWith("wm:")) return;
    const i = parseInt(item, 10);
    const m = microById(u.micro_id!)!;
    const items = wordMatchItems(m);
    const w = items[i];
    if (!w) return;
    const { correct } = wordOptions("w" + w[0]);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "word", "w" + w[0], false, m.id);
    const nu = getUser(tg)!;
    const more = i + 1 < items.length;
    const kb = more
      ? new InlineKeyboard().text("Дальше →", cb(nu, `q:WM:${i + 1}`))
      : new InlineKeyboard().text("К правилу →", cb(nu, "q:N"));
    await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(wordFull(w)) }), kb);
    return;
  }

  if (scope === "N") {
    if (u.state !== "NOTES" || u.step !== "nm") return;
    const v = lessonV4(u.micro_id!);
    const { correct, opts } = grammarOptions(v.grammar.id);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "grammar", v.grammar.id, false, u.micro_id!);
    const nu = transition(tg, { state: "DRILL", step: "dr:0" });
    await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(opts[correct]) }));
    await replyHtml(ctx, "Теперь подстановочная цепочка:", btnKb(nu, [["К упражнению →", "q:D:0"]]));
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
    const { correct, opts } = kind === "word"
      ? (prod ? wordOptionsZh(ref.slice(1)) : wordOptions(ref))
      : grammarOptions(ref);
    const ok = opt === correct;
    srsAnswer(db, tg, kind, ref, ok, "SF");
    const full = kind === "word" ? wordFull(WORD_INDEX[ref]) : (opts[correct] ?? ref);
    await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: esc(full) }));
    return advanceSrs(ctx, getUser(tg)!, ok);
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
    if (u.state === "SELF") return handleSelfSubmit(ctx, u, text);
    await replyHtml(ctx, V(ctx, "hint"), menu);
  });
});

// ---------- напоминания ----------

async function reminderTick(): Promise<void> {
  const now = new Date();
  const users = db.prepare("SELECT * FROM users WHERE reminders = 1 AND level_start IS NOT NULL AND goal IS NOT NULL").all() as unknown as UserRow[];
  for (const u of users) {
    const due = dueItems(db, u.tg_id, 0).length;
    if (!shouldRemind({ reminders: u.reminders, level_start: u.level_start, goal: u.goal, last_reminder_date: u.last_reminder_date, last_active_date: u.last_active_date, tz_offset: u.tz_offset ?? 3 }, now, due)) continue;
    setUser(u.tg_id, { last_reminder_date: now.toISOString().slice(0, 10) });
    logEvent(u.tg_id, "reminder_sent");
    await enqueue(u.tg_id, async () => {
      await throttle();
      try {
        await bot.api.sendMessage(u.tg_id, vika("reminder", {}, u.tg_id, 0), {
          parse_mode: "HTML",
          reply_markup: rowKb(getUser(u.tg_id)!, [[BTN.today, "d:today"]]) as never,
        });
      } catch (e) {
        console.warn("reminder send failed:", (e as Error).message);
      }
    });
  }
}
setInterval(() => { reminderTick().catch((e) => console.error("reminder tick:", e)); }, 3_600_000);

// ---------- ошибки и остановка ----------

bot.catch((err) => {
  console.error("bot error:", err.error instanceof Error ? err.error.stack : err.error);
  const ctx = err.ctx;
  const tg = ctx.from?.id;
  if (tg) {
    enqueue(tg, async () => {
      try {
        await ctx.reply("Что-то пошло не так. Нажми 📅 Сегодня — продолжим с того же места.", { reply_markup: menu });
      } catch { /* ignore */ }
    }).catch(() => {});
  }
});

for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.on(sig, () => {
    console.log(`Получен ${sig}, останавливаюсь…`);
    bot.stop().catch(() => {}).finally(() => {
      try { db.close(); } catch { /* ignore */ }
      process.exit(0);
    });
  });
}

bot.start({
  onStart: (inst) => {
    console.log(`${BOT_PROFILE.name} запущен как @${inst.username}`);
  },
});

export { reminderTick, parseCb, cb };
