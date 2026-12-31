// src/bot.ts — Вика: Telegram-бот HSK 1 (3.0). grammY, FSM, SRS, аудио.
import "dotenv/config";
import { Bot, Context, InlineKeyboard, Keyboard } from "grammy";
import { db, nowIso } from "./db.js";
import { dueItems, answer as srsAnswer, addError, kindOf } from "./srs.js";
import {
  esc, hash, rotate, pickN, lessonHeader,
  optionsIkb, nextIkb, goalIkb, levelIkb, toneIkb,
} from "./ui.js";
import { sendAudio } from "./audio.js";
import {
  wordFull, wordOptions, grammarOptions, wordOptionsZh, hookOptions, placementOptions, selfAccepts,
} from "./options.js";
import { BOT_PROFILE, BTN, vika } from "./data/bot/copy.js";
import { microById, WORD_INDEX, GRAMMAR_INDEX, allowedUpTo } from "./data/bot/curriculum.js";
import { CONTENT, GOALS, GRAMMAR_EX, PLACEMENT_WORDS, TONE_PY, TONE_ZH, type Goal } from "./data/bot/lessons_content.js";
import {
  ensureUser, getUser, setUser, firstIncomplete, markCompleted, markParentsCompleted,
  startLesson, progressStats, GOAL_LABEL, LESSON_STATES, LEGACY_LESSON_STATES, type UserRow,
} from "./fsm.js";

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error("BOT_TOKEN не задан в .env");
  process.exit(1);
}

const bot = new Bot(BOT_TOKEN);
const uid = (ctx: Context) => ctx.from!.id;
const mid = (ctx: Context) => ctx.message?.message_id ?? ctx.callbackQuery?.message?.message_id ?? 0;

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

// Отправленные аудио-сообщения (в памяти)
const audioMsgs = new Map<string, { chatId: number; msgId: number }[]>();
const trackAudio = (tg: number, msg: { message_id: number; chat: { id: number } } | undefined): void => {
  if (!msg) return;
  const k = String(tg);
  audioMsgs.set(k, [...(audioMsgs.get(k) ?? []), { chatId: msg.chat.id, msgId: msg.message_id }]);
};
async function dropAudios(ctx: Context, tg: number): Promise<void> {
  const k = String(tg);
  for (const { chatId, msgId } of audioMsgs.get(k) ?? []) {
    await ctx.api.deleteMessage(chatId, msgId).catch(() => {});
  }
  audioMsgs.set(k, []);
}

const editQ = async (ctx: Context, text: string, markup?: InlineKeyboard): Promise<void> => {
  await dropAudios(ctx, uid(ctx));
  try {
    await ctx.editMessageText(text, { parse_mode: "HTML", reply_markup: markup });
  } catch (e) {
    const desc = (e as { description?: string })?.description ?? String(e);
    if (/message is not modified/i.test(desc)) return;
    await ctx.reply(text, { parse_mode: "HTML", reply_markup: markup as never }).catch(() => {});
  }
};

const V = (ctx: Context, key: string, vars: Record<string, string | number> = {}) =>
  vika(key, vars, uid(ctx), mid(ctx));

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

async function placementQuestion(ctx: Context, q: number, edit = false): Promise<void> {
  const { opts, word } = placementOptions(q);
  const text = `${V(ctx, "placement_q", { zh: word[0], py: word[1] })} (${q + 1}/${PLACEMENT_WORDS.length})`;
  const kb = optionsIkb(opts, (o) => `a:PL:${q}:${o}`);
  if (edit) await editQ(ctx, text, kb);
  else await replyHtml(ctx, text, kb);
}

function placementDone(ctx: Context, u: UserRow, score: number): Promise<void> {
  if (score >= 6) markParentsCompleted(u.tg_id, ["L01a", "L01b", "L02a", "L02b", "L03a", "L03b"]);
  setUser(u.tg_id, { state: "ONBOARD_GOAL", step: null });
  return (async () => {
    await replyHtml(ctx, V(ctx, score >= 6 ? "placement_pass" : "placement_fail", { score }));
    await showGoal(ctx);
  })();
}

// ---------- ZERO_MODULE ----------

async function renderZero(ctx: Context, u: UserRow): Promise<void> {
  const st = u.step ?? "z0";
  if (st === "z0") {
    await replyHtml(ctx, `${V(ctx, "zero")}\n\n${V(ctx, "zero_card")}`);
    for (let i = 0; i < TONE_ZH.length; i++) {
      trackAudio(u.tg_id, await sendAudio(ctx, TONE_ZH[i], {
        fallbackText: `🔊 Аудио не загрузилось: слог «ма», тон ${i + 1} (${TONE_PY[i]})`,
        caption: `Слог «ма», тон ${i + 1} (${TONE_PY[i]})`,
      }));
    }
    await replyHtml(ctx, "Понял(а)? Проверим на слух.", nextIkb("Поехали", "z:0:0"));
  } else if (st.startsWith("zq:")) {
    return renderToneQuestion(ctx, u, false);
  } else if (st === "zp") {
    await replyHtml(ctx, V(ctx, "kb_note"));
    await replyHtml(ctx, "Раскладку настроил(а)?", nextIkb(BTN.zero_go, "z:done"));
  }
}

async function renderToneQuestion(ctx: Context, u: UserRow, edit: boolean): Promise<void> {
  const st = u.step ?? "zq:0:0";
  const i = parseInt(st.split(":")[1], 10);
  const seq = zeroSeq(u.tg_id);
  const text = `${V(ctx, "tone_test")} (${i + 1}/${seq.length})`;
  if (edit) await editQ(ctx, text, toneIkb());
  else {
    await dropAudios(ctx, u.tg_id);
    await replyHtml(ctx, text, toneIkb());
  }
  trackAudio(u.tg_id, await sendAudio(ctx, TONE_ZH[seq[i]], { fallbackText: `🔊 Аудио не загрузилось: слог «ма» (${TONE_PY[seq[i]]})`, caption: "Слог «ма»" }));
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
  const fb = V(ctx, ok ? "tone_ok" : "tone_wrong", { tone: target + 1 });
  if (i + 1 < seq.length) {
    setUser(u.tg_id, { step: `zq:${i + 1}:${sc}` });
    await editQ(ctx, fb, nextIkb(BTN.next, `q:ZT:${i + 1}`));
  } else if (sc >= 4) {
    setUser(u.tg_id, { step: "zp" });
    await editQ(ctx, `${fb}\n\n${V(ctx, "tone_pass", { score: sc })}`, nextIkb(BTN.next, "z:zp"));
  } else {
    await editQ(ctx, `${fb}\n\n${V(ctx, "tone_fail", { score: sc })}`);
    for (let i2 = 0; i2 < TONE_ZH.length; i2++) {
      trackAudio(u.tg_id, await sendAudio(ctx, TONE_ZH[i2], {
        fallbackText: `🔊 Аудио не загрузилось: тон ${i2 + 1} (${TONE_PY[i2]})`,
        caption: `Тон ${i2 + 1} (${TONE_PY[i2]})`,
      }));
    }
    await replyHtml(ctx, "Повторим?", nextIkb("Попробовать ещё раз", "z:0:0"));
  }
}

// ---------- SRS ----------

function parseStepRefs(step: string): { idx: number; score: number; refs: string[] } {
  const m = step.match(/^[a-z]+:(\d+):(\d+)\|(.*)$/);
  if (!m) return { idx: 0, score: 0, refs: [] };
  return { idx: parseInt(m[1], 10), score: parseInt(m[2], 10), refs: m[3].split(",") };
}

async function showSrsQuestion(ctx: Context, scope: "WU" | "SF", step: string, edit = false): Promise<void> {
  const { idx, refs } = parseStepRefs(step);
  const ref = refs[idx];
  if (!ref) return;
  const kind = kindOf(ref);
  let text: string;
  if (kind === "word") {
    const w = WORD_INDEX[ref];
    text = `${V(ctx, "q_word", { zh: w[0], py: w[1] })} (${idx + 1}/${refs.length})`;
  } else {
    const g = GRAMMAR_INDEX[ref];
    text = `${V(ctx, "q_grammar", { g: g ? g.formula : ref })} (${idx + 1}/${refs.length})`;
  }
  const { opts } = kind === "word" ? wordOptions(ref) : grammarOptions(ref);
  const kb = optionsIkb(opts, (o) => `a:${scope}:${idx}:${o}`);
  if (edit) await editQ(ctx, text, kb);
  else await replyHtml(ctx, text, kb);
}

// ---------- урок: HOOK / WORDS / PATTERN / DIALOGUE / SELF / SUMMARY ----------

/** HOOK: обещание + аудио заголовочной фразы + угадай перевод. */
async function renderHook(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const { opts } = hookOptions(m.id);
  const text = `${V(ctx, "hook", { title: `<b>${m.title_zh}</b>`, ru: m.title_ru })}`;
  const kb = optionsIkb(opts, (o) => `a:H:${o}`);
  await replyHtml(ctx, text, kb);
  trackAudio(u.tg_id, await sendAudio(ctx, m.title_zh, { fallbackText: `🔊 Аудио не загрузилось: ${m.title_zh} (<code>${m.title_ru}</code>)`, caption: m.title_zh }));
}

/** WORDS: список слов урока с аудио, затем мини-матчинг hanzi→перевод. */
async function renderWords(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  if (u.step === "wm") return renderWordMatch(ctx, u, 0);
  const list = m.words.map(([zh, py, ru]) => `<b>${zh}</b>  <code>${py}</code> — ${ru}`).join("\n");
  await replyHtml(ctx, `${V(ctx, "words")}\n\n${list}`, nextIkb("Проверим →", "q:W:0"));
  for (const [zh, py] of m.words) {
    trackAudio(u.tg_id, await sendAudio(ctx, zh, { fallbackText: `🔊 ${zh} (<code>${py}</code>)`, caption: `<b>${zh}</b> <code>${py}</code>` }));
  }
}

async function renderWordMatch(ctx: Context, u: UserRow, i: number, edit = false): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const w = m.words[i];
  if (!w) return toPattern(ctx, u, 0);
  const { opts } = wordOptions("w" + w[0]);
  const text = `${V(ctx, "wmatch", { zh: w[0] })} (${i + 1}/${m.words.length})`;
  const kb = optionsIkb(opts, (o) => `a:W:${i}:${o}`);
  if (edit) await editQ(ctx, text, kb);
  else await replyHtml(ctx, text, kb);
}

async function toPattern(ctx: Context, u: UserRow, gidx: number): Promise<void> {
  await dropAudios(ctx, u.tg_id);
  setUser(u.tg_id, { state: "PATTERN", step: `p:${gidx}` });
  return renderPattern(ctx, getUser(u.tg_id)!, gidx);
}

/** PATTERN: пример → формула → объяснение → продукция (сборка) → MCQ. */
async function renderPattern(ctx: Context, u: UserRow, gidx: number): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const g = m.grammar[gidx];
  if (!g) return toDialogue(ctx, u);
  const ex = GRAMMAR_EX[g.id];
  const text =
    `📖 <b>${esc(g.ru)}</b> <i>(${gidx + 1}/${m.grammar.length})</i>\n\n` +
    (ex ? `Пример: <code>${esc(ex.correct)}</code>\n\n` : "") +
    `Формула: <code>${esc(g.formula)}</code>\n\n` +
    esc(g.explain);
  await replyHtml(ctx, text, nextIkb("Соберу сам →", `q:P:${gidx}`));
}

async function renderPatternBuild(ctx: Context, u: UserRow, gidx: number, edit = false): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const g = m.grammar[gidx];
  const bi = CONTENT[m.id].builder.find((b) => b.g === g.id);
  if (!bi) return renderPatternMcq(ctx, u, gidx, false);
  picks.set(`${u.tg_id}|${m.id}|${gidx}`, []);
  const text = `🧩 Собери: <b>${esc(bi.prompt_ru)}</b>\n\n${V(ctx, "builder")}`;
  if (edit) await editQ(ctx, text, builderKb(gidx, bi, []));
  else await replyHtml(ctx, text, builderKb(gidx, bi, []));
}

async function renderPatternMcq(ctx: Context, u: UserRow, gidx: number, edit: boolean): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const g = m.grammar[gidx];
  const { opts } = grammarOptions(g.id);
  const text = V(ctx, "gq");
  const kb = optionsIkb(opts, (o) => `a:P:${gidx}:${o}`);
  if (edit) await editQ(ctx, text, kb);
  else await replyHtml(ctx, text, kb);
}

function builderKb(gidx: number, bi: { tokens: string[] }, used: number[]): InlineKeyboard {
  const k = new InlineKeyboard();
  bi.tokens.forEach((t, k2) => {
    if (used.includes(k2)) return;
    k.text(t, `bi:${gidx}:${k2}`);
    if (k2 % 3 === 2 || k2 === bi.tokens.length - 1) k.row();
  });
  k.text("↩️ Заново", "br");
  return k;
}

const picks = new Map<string, number[]>();

/** DIALOGUE: ситуация по-русски + реплики + аудио (голоса А/Б). */
async function renderDialogue(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const c = CONTENT[u.micro_id!];
  const goal = (GOALS.includes(u.goal as Goal) ? u.goal : "self") as Goal;
  const lines = c.dialogue[goal];
  const body = lines.map((l) => `<b>${l.speaker}:</b> ${boldWords(l.zh, m.words)}\n<code>${l.py}</code>\n${l.ru}`).join("\n\n");
  await replyHtml(ctx, `${V(ctx, "dialogue")}\n\n<i>${esc(c.situation)}</i>\n\n${body}`, nextIkb("Поговорим обо мне →", "q:S"));
  for (const l of lines) {
    trackAudio(u.tg_id, await sendAudio(ctx, l.zh, {
      fallbackText: `🔊 Аудио не загрузилось: ${l.zh} (<code>${l.py}</code>)`,
      caption: `<b>${l.speaker}:</b> ${l.zh} <code>${l.py}</code>`,
      voice: l.speaker === "Б" ? "B" : "A",
    }));
  }
}

function boldWords(zh: string, words: [string, string, string][]): string {
  let out = esc(zh);
  for (const w of [...new Set(words.map((x) => x[0]))].sort((a, b) => b.length - a.length)) {
    out = out.split(esc(w)).join(`<b>${esc(w)}</b>`);
  }
  return out;
}

/** SELF: вопрос про ученика + свободный ввод + кнопка-подсказка. */
async function renderSelf(ctx: Context, u: UserRow): Promise<void> {
  const c = CONTENT[u.micro_id!];
  await replyHtml(ctx, `${V(ctx, "self")}\n\n${esc(c.self.q_ru)}\n<code>${esc(c.self.q_zh)}</code>\n\n<i>${V(ctx, "self_hint")}</i>`,
    ikb(["Показать ответ", `q:SA:${0}`], ["Не знаю, дальше", "q:SD"]));
}

async function handleSelfSubmit(ctx: Context, u: UserRow, text: string): Promise<void> {
  const c = CONTENT[u.micro_id!];
  const m = microById(u.micro_id!);
  const allowedAll = m ? allowedUpTo(m.id).words.map((w) => w.zh) : [];
  const ok = selfAccepts(c.self.a_zh, allowedAll, text);
  if (!ok && m && m.words.length) addError(db, u.tg_id, "word", "w" + m.words[0][0]);
  const fb = ok ? V(ctx, "praise", { full: `${c.self.a_zh} (${c.self.a_ru})` }) : `${V(ctx, "wrong", { full: `${c.self.a_zh} (${c.self.a_ru})` })}`;
  setUser(u.tg_id, { state: "SUMMARY", step: "sum" });
  await replyHtml(ctx, fb, nextIkb("Итоги урока →", "q:SUM"));
}

async function renderSummary(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  markCompleted(u.tg_id, u.micro_id!);
  const title = m.title_ru ?? u.micro_id ?? "";
  const words = m.words.length;
  const next = firstIncomplete(u.tg_id, u.goal ?? "self");
  setUser(u.tg_id, { state: "PROGRESS", micro_id: null, step: null });
  await replyHtml(ctx, V(ctx, "summary", { title, words }));
  if (next) {
    await replyHtml(ctx, V(ctx, "lesson_done", { micro: title, words }), ikb([BTN.new_lesson, "n:next"], [BTN.errors, "e:go"]));
  } else {
    await replyHtml(ctx, V(ctx, "all_done"), menu);
  }
}

async function toDialogue(ctx: Context, u: UserRow): Promise<void> {
  await dropAudios(ctx, u.tg_id);
  setUser(u.tg_id, { state: "DIALOGUE", step: "d" });
  return renderDialogue(ctx, getUser(u.tg_id)!);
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

// ---------- renderStep ----------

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
    case "HOOK": return renderHook(ctx, u);
    case "WORDS":
      if (step === "wm") return renderWordMatch(ctx, u, 0);
      return renderWords(ctx, u);
    case "PATTERN": {
      const gidx = parseInt((step ?? "p:0").split(":")[1] ?? "0", 10);
      if ((step ?? "").startsWith("pb:")) return renderPatternBuild(ctx, u, gidx);
      if ((step ?? "").startsWith("pm:")) return renderPatternMcq(ctx, u, gidx, false);
      return renderPattern(ctx, u, gidx);
    }
    case "DIALOGUE": return renderDialogue(ctx, u);
    case "SELF": return renderSelf(ctx, u);
    case "SUMMARY": return renderSummary(ctx, u);
    case "SRS_FREE":
      if (step === "sd") { await replyHtml(ctx, V(ctx, "menu"), menu); return; }
      return showSrsQuestion(ctx, "SF", step ?? "");
    default: {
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
  // безопасный сброс сессий из старой схемы (WARMUP/THEORY/…)
  if (u.state && LEGACY_LESSON_STATES.has(u.state)) {
    const next = firstIncomplete(u.tg_id, u.goal);
    if (next) { startLesson(u.tg_id, next); return renderStep(ctx, getUser(u.tg_id)!); }
  }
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

async function handleErrors(ctx: Context): Promise<void> {
  const u = ensureUser(uid(ctx));
  const due = dueItems(db, u.tg_id, 0).slice(0, 10);
  if (due.length === 0) { await replyHtml(ctx, V(ctx, "errors_empty"), menu); return; }
  const step = `sf:0:0|${due.map((d) => d.ref_id).join(",")}`;
  setUser(u.tg_id, { state: "SRS_FREE", step });
  await replyHtml(ctx, V(ctx, "srs_free"));
  await showSrsQuestion(ctx, "SF", step);
}

bot.on("callback_query:data", async (ctx) => {
  const data = ctx.callbackQuery.data ?? "";
  const [head, ...rest] = data.split(":");
  try {
    if (head === "n") await onNext(ctx);
    else if (head === "e") await handleErrors(ctx);
    else if (head === "g") await onGoal(ctx, rest[0]);
    else if (head === "l") await onLevel(ctx, rest[0]);
    else if (head === "t") await onTone(ctx, rest[0]);
    else if (head === "z") {
      const u = ensureUser(uid(ctx));
      if (rest[0] === "done") { setUser(u.tg_id, { state: "ONBOARD_GOAL", step: null }); await showGoal(ctx); }
      else if (rest[0] === "zp") { setUser(u.tg_id, { state: "ZERO_MODULE", step: "zp" }); await renderZero(ctx, getUser(u.tg_id)!); }
      else { setUser(u.tg_id, { state: "ZERO_MODULE", step: `zq:${rest[0] ?? 0}:${rest[1] ?? 0}` }); await renderZero(ctx, getUser(u.tg_id)!); }
    }
    else if (head === "a") await onAnswer(ctx, rest);
    else if (head === "q") await onQuizNext(ctx, rest[0] ?? "", rest[1] ?? "");
    else if (head === "bi") await onBuilderToken(ctx, rest[0], rest[1]);
    else if (head === "br") {
      const u = ensureUser(uid(ctx));
      const gidx = parseInt((u.step ?? "p:0").split(":")[1] ?? "0", 10);
      if (u.state === "PATTERN" && (u.step ?? "").startsWith("pb:")) {
        picks.delete(`${u.tg_id}|${u.micro_id}|${gidx}`);
        await renderPatternBuild(ctx, u, gidx, true);
      }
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
  if (st === "PROGRESS" || !st) {
    const next = firstIncomplete(u.tg_id, u.goal ?? "self");
    if (next) {
      await replyHtml(ctx, V(ctx, "first_lesson"));
      startLesson(u.tg_id, next);
      return renderStep(ctx, getUser(u.tg_id)!);
    }
    return replyHtml(ctx, V(ctx, "all_done"), menu);
  }
  if (st === "SRS_FREE") {
    setUser(u.tg_id, { state: "PROGRESS", step: null });
    await replyHtml(ctx, V(ctx, "menu"), menu);
    return;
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
    if (next) { await replyHtml(ctx, V(ctx, "first_lesson")); startLesson(u.tg_id, next); return renderStep(ctx, getUser(u.tg_id)!); }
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
    if (u.state !== "PLACEMENT" || q !== parseInt((u.step ?? "p:0:0").split(":")[1], 10)) return;
    const { correct, word } = placementOptions(q);
    const ok = opt === correct;
    const score = parseInt((u.step ?? "p:0:0").split(":")[2], 10) + (ok ? 1 : 0);
    const full = wordFull(word);
    if (q + 1 < PLACEMENT_WORDS.length) {
      setUser(tg, { step: `p:${q + 1}:${score}` });
      await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full }), nextIkb(BTN.next, `q:PL:${q + 1}`));
    } else {
      await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full }));
      await placementDone(ctx, getUser(tg)!, score);
    }
    return;
  }

  if (scope === "H") {
    if (u.state !== "HOOK") return;
    const { correct } = hookOptions(u.micro_id!);
    const m = microById(u.micro_id!);
    if (!m) return;
    const ok = opt === correct;
    await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full: `${m.title_zh} — ${m.title_ru}` }));
    await dropAudios(ctx, tg);
    setUser(tg, { state: "WORDS", step: "w" });
    return renderWords(ctx, getUser(tg)!);
  }

  if (scope === "W") {
    const i = parseInt(item, 10);
    const m = microById(u.micro_id!);
    if (!m || u.state !== "WORDS" || u.step !== "wm") return;
    const w = m.words[i];
    if (!w) return toPattern(ctx, u, 0);
    const { correct } = wordOptions("w" + w[0]);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "word", "w" + w[0], false, u.micro_id!);
    const full = wordFull(w);
    if (i + 1 < m.words.length) {
      await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full }), nextIkb(BTN.next, `q:W:${i + 1}`));
    } else {
      await editQ(ctx, V(ctx, ok ? "praise" : "wrong", { full }), nextIkb("К правилам →", "q:P:0"));
    }
    return;
  }

  if (scope === "P") {
    const gidx = parseInt(item, 10);
    const m = microById(u.micro_id!);
    if (!m || u.state !== "PATTERN" || (u.step ?? "") !== `pm:${gidx}`) return;
    const g = m.grammar[gidx];
    const { correct } = grammarOptions(g.id);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "grammar", g.id, false, u.micro_id!);
    const full = GRAMMAR_EX[g.id]?.correct ?? g.formula;
    const fb = V(ctx, ok ? "praise" : "wrong", { full });
    if (gidx + 1 < m.grammar.length) {
      setUser(tg, { step: `p:${gidx + 1}` });
      await editQ(ctx, fb, nextIkb(BTN.next, `q:P:${gidx + 1}`));
    } else {
      await editQ(ctx, fb, nextIkb("К диалогу →", "q:D"));
    }
    return;
  }

  // SRS free
  const prefix = "sf";
  if (!u.state || u.state !== "SRS_FREE" || !(u.step ?? "").startsWith(`${prefix}:`)) return;
  const { idx, score, refs } = parseStepRefs(u.step ?? "");
  const ref = refs[idx];
  if (!ref || idx !== parseInt(item, 10)) return;
  const kind = kindOf(ref);
  const { correct } = kind === "word" ? wordOptions(ref) : grammarOptions(ref);
  const ok = opt === correct;
  srsAnswer(db, tg, kind, ref, ok, "SF");
  const full = kind === "word" ? wordFull(WORD_INDEX[ref]) : (GRAMMAR_EX[ref]?.correct ?? ref);
  const fb = V(ctx, ok ? "praise" : "wrong", { full });
  const total = refs.length;
  const nscore = score + (ok ? 1 : 0);
  if (idx + 1 < total) {
    setUser(tg, { step: `sf:${idx + 1}:${nscore}|${refs.join(",")}` });
    await editQ(ctx, fb, nextIkb(BTN.next, `q:SF:${idx + 1}`));
  } else {
    setUser(tg, { state: "PROGRESS", step: null });
    await editQ(ctx, `${fb}\n\n${V(ctx, "srs_done", { correct: nscore, total })}`, nextIkb(BTN.new_lesson, "n:next"));
  }
}

async function onQuizNext(ctx: Context, scope: string, arg: string): Promise<void> {
  const u = ensureUser(uid(ctx));
  const n = parseInt(arg, 10);
  const st = u.step ?? "";
  if (scope === "SF" && u.state === "SRS_FREE" && st.startsWith("sf:") && parseStepRefs(st).idx === n) return showSrsQuestion(ctx, "SF", st, true);
  if (scope === "PL" && u.state === "PLACEMENT" && st.startsWith("p:") && parseInt(st.split(":")[1], 10) === n) return placementQuestion(ctx, n, true);
  if (scope === "ZT" && u.state === "ZERO_MODULE" && st.startsWith("zq:") && parseInt(st.split(":")[1], 10) === n) return renderToneQuestion(ctx, u, true);
  // WORDS: список → первый матчинг; матчинг → следующий
  if (scope === "W" && u.state === "WORDS") {
    if (st === "w") { setUser(u.tg_id, { step: "wm" }); return renderWordMatch(ctx, getUser(u.tg_id)!, 0); }
    if (st === "wm") return renderWordMatch(ctx, u, n, true);
  }
  // PATTERN: ввод → сборка; дальше по правилам
  if (scope === "P" && u.state === "PATTERN") {
    if (st === `p:${n}`) { setUser(u.tg_id, { step: `pb:${n}` }); return renderPatternBuild(ctx, getUser(u.tg_id)!, n); }
    if (st === `pm:${n}`) return renderPatternMcq(ctx, u, n, true);
    if (st === `p:${n}` || st === `pb:${n}`) return renderPattern(ctx, u, n);
  }
  if (scope === "D" && u.state === "PATTERN") return toDialogue(ctx, u);
  if (scope === "S" && u.state === "DIALOGUE") { setUser(u.tg_id, { state: "SELF", step: "s" }); return renderSelf(ctx, getUser(u.tg_id)!); }
  if (scope === "SA" && u.state === "SELF") {
    const c = CONTENT[u.micro_id!];
    await editQ(ctx, `Вот как сказать:\n\n<b>${esc(c.self.a_zh)}</b>  <code>${esc(c.self.a_ru)}</code>`, nextIkb("Итоги →", "q:SUM"));
    return;
  }
  if (scope === "SD" && u.state === "SELF") {
    setUser(u.tg_id, { state: "SUMMARY", step: "sum" });
    return renderSummary(ctx, getUser(u.tg_id)!);
  }
  if (scope === "SUM" && u.state === "SELF") {
    setUser(u.tg_id, { state: "SUMMARY", step: "sum" });
    return renderSummary(ctx, getUser(u.tg_id)!);
  }
  if (scope === "SUM" && u.state === "SUMMARY") return renderSummary(ctx, u);
}

async function onBuilderToken(ctx: Context, iStr: string, kStr: string): Promise<void> {
  const u = ensureUser(uid(ctx));
  const gidx = parseInt(iStr, 10);
  const k = parseInt(kStr, 10);
  if (u.state !== "PATTERN" || (u.step ?? "") !== `pb:${gidx}`) return;
  const m = microById(u.micro_id!);
  if (!m) return;
  const g = m.grammar[gidx];
  const bi = CONTENT[u.micro_id!].builder.find((b) => b.g === g.id);
  if (!bi) return;
  const key = `${u.tg_id}|${u.micro_id}|${gidx}`;
  const arr = picks.get(key) ?? [];
  if (Number.isNaN(k) || k < 0 || k >= bi.tokens.length || arr.includes(k) || arr.length >= bi.answer.length) return;
  arr.push(k);
  picks.set(key, arr);
  const sel = arr.map((x) => bi.tokens[x]);
  if (sel.length < bi.answer.length) {
    await editQ(ctx, `🧩 Собери: <b>${esc(bi.prompt_ru)}</b>\n\nТвой вариант: ${sel.join(" ")} <i>(${sel.length}/${bi.answer.length})</i>`, builderKb(gidx, bi, arr));
    return;
  }
  picks.delete(key);
  const ok = sel.every((t, x) => t === bi.answer[x]);
  const full = bi.answer.join(" ");
  if (!ok) srsAnswer(db, u.tg_id, "grammar", bi.g, false, u.micro_id!);
  const fb = V(ctx, ok ? "praise" : "wrong", { full });
  setUser(u.tg_id, { step: `pm:${gidx}` });
  await editQ(ctx, `${fb}\n\n${V(ctx, "gq")}`, optionsIkb(grammarOptions(g.id).opts, (o) => `a:P:${gidx}:${o}`));
}

bot.on("message:text", async (ctx) => {
  const u = ensureUser(uid(ctx));
  const text = (ctx.message.text ?? "").trim();
  try {
    if (text === BTN.today) return await handleToday(ctx);
    if (text === BTN.progress) return await handleProgress(ctx);
    if (text === BTN.errors) return await handleErrors(ctx);
    if (u.state === "SELF") return await handleSelfSubmit(ctx, u, text);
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
