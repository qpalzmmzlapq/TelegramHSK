// src/bot.ts — Вика: Telegram-бот HSK 1 (3.0). grammY, FSM, SRS, домашка, аудио.
import "dotenv/config";
import { Bot, Context, InlineKeyboard, Keyboard } from "grammy";
import { db, nowIso } from "./db.js";
import { dueItems, answer as srsAnswer, addError, kindOf } from "./srs.js";
import { runHomework } from "./homework.js";
import {
  esc, hash, rotate, pickN, lessonHeader,
  optionsIkb, nextIkb, goalIkb, levelIkb, toneIkb,
} from "./ui.js";
import { sendAudio } from "./audio.js";
import {
  wordFull, wordOptions, grammarOptions, wordOptionsZh, listeningOptions, placementOptions,
} from "./options.js";
import { BOT_PROFILE, BTN, vika } from "./data/bot/copy.js";
import { microById, WORD_INDEX, GRAMMAR_INDEX } from "./data/bot/curriculum.js";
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

/**
 * Перерисовать ТЕКУЩЕЕ сообщение (вопрос → фидбек → следующий вопрос — одна карточка,
 * без новых сообщений в чате; старые кнопки при этом исчезают).
 * Аудио текущей карточки при переходе удаляется (иначе телефон начинает воспроизводить
 * все ранее скачанные подряд). Ошибка «message is not modified» — тихо; прочие — fallback.
 */

// Отправленные аудио-сообщения (в памяти; при рестарте не удаляем — безвредно)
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
  // 8 слов из L01–L04: 6+ — база есть, пропускаем первые 3 темы (L01–L03)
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

/** Вопрос «какой тон?» — одна карточка + аудио под ней. */
async function renderToneQuestion(ctx: Context, u: UserRow, edit: boolean): Promise<void> {
  const st = u.step ?? "zq:0:0";
  const i = parseInt(st.split(":")[1], 10);
  const seq = zeroSeq(u.tg_id);
  const text = `${V(ctx, "tone_test")} (${i + 1}/${seq.length})`;
  if (edit) await editQ(ctx, text, toneIkb());
  else {
    await dropAudios(ctx, u.tg_id); // 4 тона с прошлой карточки не должны остаться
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

// ---------- SRS-вопросы (warmup / free) ----------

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

// ---------- урок: DIALOGUE (диалог = слова урока: новые слова — жирным + список в карточке) ----------

/** Слова урока в реплике — жирным (по длине, чтобы длинные не ломались короткими). */
function boldWords(zh: string, words: [string, string, string][]): string {
  let out = esc(zh);
  for (const w of [...new Set(words.map((x) => x[0]))].sort((a, b) => b.length - a.length)) {
    out = out.split(esc(w)).join(`<b>${esc(w)}</b>`);
  }
  return out;
}

async function renderDialogue(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const c = CONTENT[u.micro_id!];
  const goal = (GOALS.includes(u.goal as Goal) ? u.goal : "self") as Goal;
  const lines = c.dialogue[goal];
  // legacy-шаг d:q («кто говорит» больше нет) показываем как начало диалога
  if (u.step === "d:done") {
    // слова проверены, осталось только перейти в аудирование (не сломать карточку при /today)
    return replyHtml(ctx, "✅ Слова урока проверены. Дальше — аудирование 👂", nextIkb("К аудированию →", "q:LS"));
  }
  if ((u.step ?? "d:0") !== "d:0" && u.step !== "d:q") {
    return renderWordQuiz(ctx, u, parseInt((u.step ?? "tw:0").slice(3), 10));
  }
  const body = lines.map((l) => `<b>${l.speaker}:</b> ${boldWords(l.zh, m.words)}\n<code>${l.py}</code>\n${l.ru}`).join("\n\n");
  const words = m.words.length
    ? `\n\n${V(ctx, "dialogue_words")}\n${m.words.map(([zh, py, ru]) => `<b>${zh}</b>  <code>${py}</code> — ${ru}`).join("\n")}`
    : "";
  await replyHtml(
    ctx,
    `${V(ctx, "dialogue")}\n\n${body}${words}`,
    nextIkb(m.words.length ? "Проверить слова →" : "К аудированию →", m.words.length ? "q:TW:0" : "q:LS"),
  );
  for (const l of lines) {
    trackAudio(u.tg_id, await sendAudio(ctx, l.zh, {
      fallbackText: `🔊 Аудио не загрузилось: ${l.zh} (<code>${l.py}</code>)`,
      caption: `<b>${l.speaker}:</b> ${l.zh} <code>${l.py}</code>`,
      voice: l.speaker === "Б" ? "B" : "A",
    }));
  }
}

/** Переход в аудирование (новая карточка). */
async function toListening(ctx: Context, u: UserRow, i = 0): Promise<void> {
  await dropAudios(ctx, u.tg_id);
  setUser(u.tg_id, { state: "LISTENING", step: `ls:${i}` });
  return renderListening(ctx, getUser(u.tg_id)!, i);
}

// ---------- урок: THEORY (тема+грамматика → правило: формула → объяснение → пример → проверка) ----------

/** Карточка начала урока: тема урока + список грамматик, которые сейчас разберём. */
async function renderLessonHead(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const list = m.grammar.map((g, i) => `${i + 1}. <b>${g.zh}</b> — ${g.ru}`).join("\n");
  await replyHtml(ctx, `${lessonHeader(m)}\n\n${V(ctx, "theory")}\n\n${list}`, nextIkb("Начнём →", "q:TH"));
}

/** Теория завершена → диалог. */
async function toDialogue(ctx: Context, u: UserRow): Promise<void> {
  await dropAudios(ctx, u.tg_id);
  setUser(u.tg_id, { state: "DIALOGUE", step: "d:0" });
  await replyHtml(ctx, V(ctx, "theory_done"));
  return renderDialogue(ctx, getUser(u.tg_id)!);
}

function wordQuizRefs(m: { id: string; words: [string, string, string][] }): string[] {
  if (m.words.length === 0) return [];
  const n = Math.min(4, m.words.length);
  return pickN(m.words, n, m.id + "wz").map((w) => w[0]);
}

// ---------- урок: THEORY (тема+грамматика → правило: формула → объяснение → пример → проверка) ----------

async function renderTheoryStep(ctx: Context, u: UserRow): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const step = u.step ?? "t0";
  if (step === "t0" || step === "") return renderLessonHead(ctx, u);
  if (step.startsWith("t:")) {
    const gidx = parseInt(step.slice(2), 10);
    if (gidx < m.grammar.length) return renderRule(ctx, u, gidx);
  }
  // t:d / legacy (t:v, tw:*) — теория готова, идём к диалогу
  return toDialogue(ctx, u);
}

async function renderRule(ctx: Context, u: UserRow, gidx: number, edit = false): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const g = m.grammar[gidx];
  const ex = GRAMMAR_EX[g.id];
  const parts: string[] = [
    `📖 <b>${g.zh}</b> — ${g.ru} <i>(${gidx + 1}/${m.grammar.length})</i>\n\n` +
    `${V(ctx, "rule", { formula: `<code>${esc(g.formula)}</code>` })}\n\n` +
    g.explain +
    (ex ? `\n\nПример: <code>${esc(ex.correct)}</code>\n\n${V(ctx, "gq")}` : "")
  ];
  const kb = ex ? optionsIkb(grammarOptions(g.id).opts, (o) => `a:TG:${gidx}:${o}`) : nextIkb(BTN.next);
  if (edit) await editQ(ctx, parts.join("\n\n"), kb);
  else await replyHtml(ctx, parts.join("\n\n"), kb);
}

async function renderWordQuiz(ctx: Context, u: UserRow, i: number, edit = false): Promise<void> {
  const m = microById(u.micro_id!);
  if (!m) return;
  const refs = wordQuizRefs(m);
  const ref = refs[i];
  if (!ref) return;
  const w = WORD_INDEX["w" + ref];
  const { opts } = wordOptionsZh(ref);
  const text = `${V(ctx, "wq", { ru: w[2] })} (${i + 1}/${refs.length})`;
  const kb = optionsIkb(opts, (o) => `a:TW:${i}:${o}`);
  if (edit) await editQ(ctx, text, kb);
  else await replyHtml(ctx, text, kb);
}

/** Аудирование: карточка «что услышал?» — БЕЗ иероглифов (их и надо угадать) + аудио под ней. */
async function renderListening(ctx: Context, u: UserRow, i: number, edit = false): Promise<void> {
  const li = CONTENT[u.micro_id!].listening[i];
  const { opts } = listeningOptions(u.micro_id!, i);
  const text = `${V(ctx, "listening")} (${i + 1}/3)`;
  const kb = optionsIkb(opts, (o) => `a:${u.micro_id}:L${i}:${o}`);
  if (edit) await editQ(ctx, text, kb);
  else await replyHtml(ctx, text, kb);
  trackAudio(u.tg_id, await sendAudio(ctx, li.audio_zh, { fallbackText: `🔊 Аудио не загрузилось: <code>${li.py}</code>` }));
}

/** Builder: выбор токенов ПРЯМО В КАРТОЧКЕ — без отдельных сообщений «Выбрано N/M». */
function builderKb(i: number, bi: { tokens: string[] }, used: number[]): InlineKeyboard {
  const k = new InlineKeyboard();
  bi.tokens.forEach((t, k2) => {
    if (used.includes(k2)) return; // использованный токен убирается с клавиатуры
    k.text(t, `bi:${i}:${k2}`);
    if (k2 % 3 === 2 || k2 === bi.tokens.length - 1) k.row();
  });
  k.text("↩️ Заново", "br");
  return k;
}

async function builderView(ctx: Context, u: UserRow, i: number, edit: boolean): Promise<void> {
  const bi = CONTENT[u.micro_id!].builder[i - 3];
  picks.set(`${u.tg_id}|${u.micro_id}|${i}`, []);
  const text = `🧩 Собери: <b>${esc(bi.prompt_ru)}</b> <i>(${i - 2}/3)</i>\n\n${V(ctx, "builder")}`;
  if (edit) await editQ(ctx, text, builderKb(i, bi, []));
  else await replyHtml(ctx, text, builderKb(i, bi, []));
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
    else head = V(ctx, "praise", { full: `${r.corrected_zh} (${r.corrected_py})` });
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
    case "LISTENING": {
      const i = parseInt((step ?? "ls:0").split(":")[1], 10);
      return renderListening(ctx, u, i);
    }
    case "PRACTICE": {
      if (step === "pd") return replyHtml(ctx, "Дальше?", nextIkb(BTN.next));
      const i = parseInt((step ?? "pr:3").split(":")[1], 10);
      if (i <= 2) return toListening(ctx, u, i); // legacy: раньше слушание было внутри практики
      return builderView(ctx, u, i, false);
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
      // z:done — финиш ZERO_MODULE; z:zp — про раскладку; z:i:score — старт/ретрай тона-тренажёра
      const u = ensureUser(uid(ctx));
      if (rest[0] === "done") {
        setUser(u.tg_id, { state: "ONBOARD_GOAL", step: null });
        await showGoal(ctx);
      } else if (rest[0] === "zp") {
        setUser(u.tg_id, { state: "ZERO_MODULE", step: "zp" });
        await renderZero(ctx, getUser(u.tg_id)!);
      } else {
        setUser(u.tg_id, { state: "ZERO_MODULE", step: `zq:${rest[0] ?? 0}:${rest[1] ?? 0}` });
        await renderZero(ctx, getUser(u.tg_id)!);
      }
    } else if (head === "a") {
      await onAnswer(ctx, rest);
    } else if (head === "q") {
      await onQuizNext(ctx, rest[0] ?? "", rest[1] ?? "");
    } else if (head === "bi") {
      await onBuilderToken(ctx, rest[0], rest[1]);
    } else if (head === "br") {
      // builder: сбросить выбор
      const u = ensureUser(uid(ctx));
      const i = parseInt((u.step ?? "pr:3").split(":")[1], 10);
      if (u.state === "PRACTICE" && i >= 3 && i <= 5) {
        picks.delete(`${u.tg_id}|${u.micro_id}|${i}`);
        await builderView(ctx, u, i, true);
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
  if (st === "WARMUP" && (step === "wd" || step === "w0")) {
    // разминка завершена — в теорию (тема урока + грамматика → объяснения)
    setUser(u.tg_id, { state: "THEORY", step: "t0" });
    return renderLessonHead(ctx, getUser(u.tg_id)!);
  }
  if (st === "THEORY") {
    if (step === "t0" || !step) {
      setUser(u.tg_id, { step: "t:0" });
      return renderRule(ctx, getUser(u.tg_id)!, 0);
    }
    if (step === "t:d" || step === "t:v" || step.startsWith("tw:")) {
      // теория завершена (или legacy-шаг) — к диалогу
      return toDialogue(ctx, u);
    }
    if (/^t:\d+$/.test(step)) {
      const gidx = parseInt(step.slice(2), 10);
      const m = microById(u.micro_id!);
      if (!m) return;
      const g = m.grammar[gidx];
      if (g && GRAMMAR_EX[g.id]) return; // вопрос на экране — «дальше» ведёт через q:TG
      // правило без проверки — дальше по списку
      if (gidx + 1 < m.grammar.length) {
        setUser(u.tg_id, { step: `t:${gidx + 1}` });
        return renderRule(ctx, getUser(u.tg_id)!, gidx + 1);
      }
      setUser(u.tg_id, { step: "t:d" });
      return toDialogue(ctx, getUser(u.tg_id)!);
    }
    // неизвестный шаг — к диалогу
    return toDialogue(ctx, u);
  }
  if (st === "DIALOGUE") {
    // legacy/страховка: «дальше» из диалога — проверить слова (если есть) или аудирование
    const m = microById(u.micro_id!);
    if (m && m.words.length > 0 && (step ?? "d:0") === "d:0") {
      setUser(u.tg_id, { step: "tw:0" });
      return renderWordQuiz(ctx, getUser(u.tg_id)!, 0);
    }
    return toListening(ctx, u);
  }
  if (st === "LISTENING") {
    const i = parseInt((step ?? "ls:0").split(":")[1], 10);
    if (i < 2) return toListening(ctx, u, i + 1);
    setUser(u.tg_id, { state: "PRACTICE", step: "pr:3" });
    await replyHtml(ctx, V(ctx, "listening_done"));
    return builderView(ctx, getUser(u.tg_id)!, 3, false);
  }
  if (st === "PRACTICE" && step === "pd") {
    setUser(u.tg_id, { state: "HOMEWORK", step: "hw:0" });
    return renderHomework(ctx, getUser(u.tg_id)!);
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
    if (u.state !== "PLACEMENT" || q !== parseInt((u.step ?? "p:0:0").split(":")[1], 10)) return; // stale-клик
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

  // --- проверки внутри урока (фидбек — в той же карточке, что и вопрос) ---

  if (scope === "TG") {
    // проверка правила в теории
    const gidx = parseInt(item, 10);
    const m = microById(u.micro_id!);
    const g = m?.grammar[gidx];
    if (!m || !g || u.state !== "THEORY" || (u.step ?? "") !== `t:${gidx}`) return; // stale-клик
    const ex = GRAMMAR_EX[g.id];
    const { correct } = grammarOptions(g.id);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "grammar", g.id, false, u.micro_id!);
    const full = ex?.correct ?? g.formula;
    const fb = V(ctx, ok ? "praise" : "wrong", { full });
    if (gidx + 1 < m.grammar.length) {
      setUser(tg, { step: `t:${gidx + 1}` });
      await editQ(ctx, fb, nextIkb(BTN.next, `q:TG:${gidx + 1}`));
    } else {
      // теория завершена — к диалогу
      setUser(tg, { step: "t:d" });
      await editQ(ctx, fb, nextIkb("К диалогу →", "q:D"));
    }
    return;
  }

  if (scope === "TW") {
    // проверка слов урока (теперь после диалога)
    const i = parseInt(item, 10);
    const m = microById(u.micro_id!);
    if (!m) return;
    const refs = wordQuizRefs(m);
    const ref = refs[i];
    if (!ref || u.state !== "DIALOGUE" || (u.step ?? "") !== `tw:${i}`) return; // stale-клик
    const w = WORD_INDEX["w" + ref];
    const { correct } = wordOptionsZh(ref);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "word", "w" + ref, false, u.micro_id!);
    const fb = V(ctx, ok ? "praise" : "wrong", { full: wordFull(w) });
    if (i + 1 < refs.length) {
      setUser(tg, { step: `tw:${i + 1}` });
      await editQ(ctx, fb, nextIkb(BTN.next, `q:TW:${i + 1}`));
    } else {
      // слова проверены — к аудированию
      setUser(tg, { step: "d:done" });
      await editQ(ctx, fb, nextIkb("К аудированию →", "q:LS"));
    }
    return;
  }

  if (scope !== "WU" && scope !== "SF") {
    // listening: a:<micro>:L<i>:<opt> — отдельная часть урока (state LISTENING)
    const i = parseInt((item ?? "").slice(1), 10);
    const li = CONTENT[scope]?.listening[i];
    if (!li || u.state !== "LISTENING" || (u.step ?? "") !== `ls:${i}`) return; // stale-клик
    const { correct } = listeningOptions(scope, i);
    const ok = opt === correct;
    if (!ok) srsAnswer(db, tg, "word", "w" + li.audio_zh, false, scope);
    const full = `${li.py} (${li.audio_zh}) — ${li.options_ru[li.correct_index]}`;
    const fb = V(ctx, ok ? "praise" : "wrong", { full });
    if (i + 1 <= 2) {
      setUser(tg, { step: `ls:${i + 1}` });
      await editQ(ctx, fb, nextIkb(BTN.next, `q:L:${i + 1}`));
    } else {
      // аудирование завершено — к сборке
      setUser(tg, { state: "PRACTICE", step: "pr:3" });
      await editQ(ctx, fb, nextIkb("К сбору →", "q:B:3"));
    }
    return;
  }

  // --- SRS: WARMUP (w) и SRS_FREE (sf) ---
  const prefix = scope === "WU" ? "w" : "sf";
  const stOk = scope === "WU" ? u.state === "WARMUP" : u.state === "SRS_FREE";
  if (!stOk || !(u.step ?? "").startsWith(`${prefix}:`)) return; // stale-клик
  const { idx, score, refs } = parseStepRefs(u.step ?? "");
  const ref = refs[idx];
  if (!ref || idx !== parseInt(item, 10)) return; // stale-клик
  const kind = kindOf(ref);
  const { correct } = kind === "word" ? wordOptions(ref) : grammarOptions(ref);
  const ok = opt === correct;
  const micro = scope === "WU" ? (u.micro_id ?? "WU") : "SF";
  srsAnswer(db, tg, kind, ref, ok, micro);
  const full = kind === "word" ? wordFull(WORD_INDEX[ref]) : (GRAMMAR_EX[ref]?.correct ?? ref);
  const fb = V(ctx, ok ? "praise" : "wrong", { full });
  const total = refs.length;
  const nscore = score + (ok ? 1 : 0);
  if (idx + 1 < total) {
    const ns = `${prefix}:${idx + 1}:${nscore}|${refs.join(",")}`;
    setUser(tg, { step: ns });
    await editQ(ctx, fb, nextIkb(BTN.next, `q:${scope}:${idx + 1}`));
    return;
  }
  const done = V(ctx, "srs_done", { correct: nscore, total });
  if (scope === "WU") {
    setUser(tg, { step: "wd" });
    await editQ(ctx, `${fb}\n\n${done}`, nextIkb(BTN.next));
  } else {
    setUser(tg, { state: "PROGRESS", step: null });
    await editQ(ctx, `${fb}\n\n${done}`, nextIkb(BTN.new_lesson, "n:next"));
  }
}

/** «Дальше» внутри шага: перерисовать текущую карточку следующим вопросом. */
async function onQuizNext(ctx: Context, scope: string, arg: string): Promise<void> {
  const u = ensureUser(uid(ctx));
  const n = parseInt(arg, 10);
  const st = u.step ?? "";
  if (scope === "WU" && u.state === "WARMUP" && st.startsWith("w:") && parseStepRefs(st).idx === n) return showSrsQuestion(ctx, "WU", st, true);
  if (scope === "SF" && u.state === "SRS_FREE" && st.startsWith("sf:") && parseStepRefs(st).idx === n) return showSrsQuestion(ctx, "SF", st, true);
  if (scope === "PL" && u.state === "PLACEMENT" && st.startsWith("p:") && parseInt(st.split(":")[1], 10) === n) return placementQuestion(ctx, n, true);
  if (scope === "ZT" && u.state === "ZERO_MODULE" && st.startsWith("zq:") && parseInt(st.split(":")[1], 10) === n) return renderToneQuestion(ctx, u, true);
  // теория: t0 → первое правило; t:n → следующее правило
  if (scope === "TH" && u.state === "THEORY" && (st === "t0" || st === "")) {
    setUser(u.tg_id, { step: "t:0" });
    return renderRule(ctx, getUser(u.tg_id)!, 0);
  }
  if (scope === "TG" && u.state === "THEORY" && st === `t:${n}`) return renderRule(ctx, u, n, true);
  if (scope === "D" && u.state === "THEORY") return toDialogue(ctx, u);
  // диалог: карточка диалога → проверка слов
  if (scope === "TW" && u.state === "DIALOGUE") {
    if (st === "d:0") {
      await dropAudios(ctx, u.tg_id); // аудио реплик не должно остаться
      setUser(u.tg_id, { step: `tw:${n}` });
      return renderWordQuiz(ctx, getUser(u.tg_id)!, n);
    }
    if (st === `tw:${n}`) return renderWordQuiz(ctx, u, n, true);
  }
  // в аудирование (из диалога: после слов или сразу, если слов нет)
  if (scope === "LS" && u.state === "DIALOGUE") {
    await dropAudios(ctx, u.tg_id);
    setUser(u.tg_id, { state: "LISTENING", step: "ls:0" });
    return renderListening(ctx, getUser(u.tg_id)!, 0);
  }
  if (scope === "LS" && u.state === "LISTENING") return toListening(ctx, u, n);
  if (scope === "L" && u.state === "LISTENING" && st === `ls:${n}`) return renderListening(ctx, u, n, true);
  if (scope === "B" && u.state === "PRACTICE" && st === `pr:${n}`) return builderView(ctx, u, n, true);
}

async function onBuilderToken(ctx: Context, iStr: string, kStr: string): Promise<void> {
  const u = ensureUser(uid(ctx));
  const i = parseInt(iStr, 10);
  const k = parseInt(kStr, 10);
  // клик должен быть по актуальной карточке builder'а — иначе тихо игнорируем
  if (u.state !== "PRACTICE" || (u.step ?? "") !== `pr:${i}` || i < 3 || i > 5) return;
  const bi = CONTENT[u.micro_id!].builder[i - 3];
  const key = `${u.tg_id}|${u.micro_id}|${i}`;
  const arr = picks.get(key) ?? [];
  if (Number.isNaN(k) || k < 0 || k >= bi.tokens.length || arr.includes(k) || arr.length >= bi.answer.length) return;
  arr.push(k);
  picks.set(key, arr);
  const sel = arr.map((x) => bi.tokens[x]);
  if (sel.length < bi.answer.length) {
    // выбор показываем ПРЯМО В КАРТОЧКЕ — отдельных сообщений нет
    await editQ(
      ctx,
      `🧩 Собери: <b>${esc(bi.prompt_ru)}</b> <i>(${i - 2}/3)</i>\n\n` +
      `Твой вариант: ${sel.join(" ")} <i>(${sel.length}/${bi.answer.length})</i>`,
      builderKb(i, bi, arr)
    );
    return;
  }
  picks.delete(key);
  const ok = sel.every((t, x) => t === bi.answer[x]);
  const full = bi.answer.join(" ");
  if (!ok) srsAnswer(db, u.tg_id, "grammar", bi.g, false, u.micro_id!);
  const fb = V(ctx, ok ? "praise" : "wrong", { full });
  if (i + 1 <= 5) {
    setUser(u.tg_id, { step: `pr:${i + 1}` });
    await editQ(ctx, fb, nextIkb(BTN.next, `q:B:${i + 1}`));
  } else {
    setUser(u.tg_id, { step: "pd" });
    await editQ(ctx, `${fb}\n\n${V(ctx, "practice_done")}`, nextIkb(BTN.next));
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
