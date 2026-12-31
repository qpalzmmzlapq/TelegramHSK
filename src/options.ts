// src/options.ts — детерминированные варианты ответов (6 вариантов) и дистракторы.
// Чистые функции: используются ботом и тестами, от сети/FSM не зависят.
import { hash, rotate, pickN } from "./ui.js";
import { MICRO, WORD_INDEX, GRAMMAR_INDEX, allowedUpTo, type W } from "./data/bot/curriculum.js";
import { PLACEMENT_WORDS, GRAMMAR_EX } from "./data/bot/lessons_content.js";

export const N_OPTS = 6;

/** Все слова базы (для дистракторов), без повторов по иероглифу. */
export const ALL_WORDS: W[] = [...new Map(MICRO.flatMap((m) => m.words).map((w) => [w[0], w])).values()];

/** correct + дистракторы → ровно до N_OPTS уникальных вариантов, позиция правильного детерминирована seed'ом. */
export function shuffleOpts(correct: string, distractors: string[], seed: string): { opts: string[]; correct: number } {
  const seen = new Set<string>([correct]);
  const opts = [correct];
  for (const d of distractors) {
    if (opts.length >= N_OPTS) break;
    if (seen.has(d)) continue;
    seen.add(d);
    opts.push(d);
  }
  const n = opts.length;
  const order = hash(seed) % n;
  return { opts: rotate(opts, order), correct: (n - order) % n };
}

/** Карточка слова для фидбека: «py (zh) — ru». */
export const wordFull = (w: [string, string, string]): string => `${w[1]} (${w[0]}) — ${w[2]}`;

/** Словарный вопрос «как по-русски»: перевод правильного слова + 5 дистракторов из базы. */
export function wordOptions(refId: string): { opts: string[]; correct: number } {
  const w = WORD_INDEX[refId];
  const pool: string[] = [];
  const seen = new Set<string>([w[2].toLowerCase()]); // регистронезависимо: «Мы» и «мы» — один вариант
  for (const x of ALL_WORDS) {
    const k = x[2].toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    pool.push(x[2]);
  }
  return shuffleOpts(w[2], pickN(pool, N_OPTS - 1, refId + "d"), refId);
}

/** «Ошибки», которые на деле допустимые варианты — в дистракторы не пускаем. */
const WRONG_BLOCKLIST: Record<string, Set<string>> = {
  "二十五": new Set(["二十五"]),
  "我明天在学校学习": new Set(["明天我在学校学习"]),
  "我晚上不忙": new Set(["晚上我不忙"]),
  "你明天上班吧": new Set(["明天你上班吧"]),
  "给我两个饺子": new Set(["我给两个饺子"]),
  "今天下雨了": new Set(["下雨了今天"]),
};

const WORD_SET = new Set(ALL_WORDS.map((w) => w[0]));
const MAX_WLEN = Math.max(...ALL_WORDS.map((w) => w[0].length));

/** Жадная сегментация CJK-строки по базе слов. null — если строка не разлагается (напр., пиньинь). */
export function tokenizeZh(s: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (!/[\u3400-\u9fff]/.test(ch)) {
      if (out.length === 0) return null;
      out[out.length - 1] += ch; // пунктуация прибивается к предыдущему токену
      i++;
      continue;
    }
    let done = false;
    for (let len = Math.min(MAX_WLEN, s.length - i); len >= 1; len--) {
      const w = s.slice(i, i + len);
      if (WORD_SET.has(w)) { out.push(w); i += len; done = true; break; }
    }
    if (!done) return null;
  }
  return out;
}

/** До 2 сгенерированных дистракторов для правила (в дополнение к 3 авторским из контента). */
export function genGrammarWrongs(correct: string, taken: string[], seed: string): string[] {
  const t = tokenizeZh(correct);
  if (!t || t.length < 2) return [];
  const last = t[t.length - 1];
  const cands: string[] = [];
  if (["吗", "吧", "呢", "了"].includes(last)) {
    cands.push(last + t.slice(0, -1).join("")); // частица вперёд
    cands.push(correct + last);                  // частица в дупле
  }
  if (t.length >= 2) cands.push([t[1], t[0], ...t.slice(2)].join("")); // swap первых двух
  if (t.length >= 3) cands.push([...t.slice(0, -2), t[t.length - 1], t[t.length - 2]].join("")); // swap последних двух
  if (t.length >= 3) cands.push([...t.slice(1), t[0]].join("")); // первый в конец
  const banned = WRONG_BLOCKLIST[correct] ?? new Set<string>();
  const takenSet = new Set([correct, ...taken, ...banned]);
  const out: string[] = [];
  for (const c of rotate(cands, hash(seed) % Math.max(1, cands.length))) {
    if (c.length < 2 || c === correct || takenSet.has(c) || out.includes(c)) continue;
    out.push(c);
    if (out.length === 2) break;
  }
  return out;
}

/** Резерв дистракторов: correct'ы других правил — реальные HSK-предложения, чужие для текущего правила. */
const OTHER_CORRECTS: string[] = [...new Set(Object.values(GRAMMAR_EX).map((e) => e.correct))];

/** Вопрос «какое предложение правильное?»: correct + 3 авторских wrong + до 2 сгенерированных + добор. */
export function grammarOptions(refId: string): { opts: string[]; correct: number } {
  const ex = GRAMMAR_EX[refId];
  if (!ex) return { opts: ["—"], correct: 0 };
  const d = [
    ...ex.wrong,
    ...genGrammarWrongs(ex.correct, ex.wrong, refId),
    ...pickN(OTHER_CORRECTS.filter((c) => c !== ex.correct), N_OPTS - 1, refId + "other"),
  ];
  return shuffleOpts(ex.correct, d, refId);
}

/** Варианты иероглифами: «как по-китайски: …?». refId — без префикса «w». */
export function wordOptionsZh(refId: string): { opts: string[]; correct: number } {
  const w = WORD_INDEX["w" + refId];
  const pool = ALL_WORDS.filter((x) => x[0] !== w[0] && x[2] !== w[2]).map((x) => x[0]);
  return shuffleOpts(w[0], pickN(pool, N_OPTS - 1, refId + "zh"), refId + "z");
}

/** Listening: 4 варианта из контента + добор переводов из allowedUpTo(micro) до 6. */
/**
 * SELF: принять свободный ответ на вопрос урока.
 * Игнорирует пробелы/пунктуацию. Принимает: точное совпадение aZh, фрагмент aZh
 * (старое мягкое поведение) и варианты паттерна 有/没有:
 *   «я+有+X» ↔ «я+没有(+X)», X — слово из allowedZh (или число+слово, напр. 三个).
 */
export function selfAccepts(aZh: string, allowedZh: string[], input: string): boolean {
  const clean = (s: string) => s.replace(/[\s，。！？!?、,.…]+/g, "");
  const a = clean(aZh);
  const t = clean(input);
  if (!t) return false;
  if (t === a) return true;
  if (a.includes(t)) return true;
  const pa = a.match(/^(.+?)(没有|有)(.*)$/);
  const pt = t.match(/^(.+?)(没有|有)(.*)$/);
  if (!pa || !pt || pt[1] !== pa[1]) return false;
  const io = pt[3];
  if (io === pa[3] || io === "") return true;
  const set = new Set(allowedZh);
  if (set.has(io)) return true;
  const NUM = "零一二两三四五六七八九十";
  let i = 0;
  while (i < io.length && NUM.includes(io[i])) i++;
  return i > 0 && i < io.length && set.has(io.slice(i));
}

/** HOOK: угадай перевод заголовочной фразы урока (ровно 3 варианта). */
export function hookOptions(microId: string): { opts: string[]; correct: number } {
  const m = MICRO.find((x) => x.id === microId)!;
  const correctRu = m.title_ru;
  const pool = MICRO.filter((x) => x.id !== microId && x.title_ru !== correctRu).map((x) => x.title_ru);
  const distractors = pickN(pool, 2, microId + "hook");
  const seen = new Set<string>([correctRu]);
  const opts = [correctRu];
  for (const d of distractors) { if (seen.has(d)) continue; seen.add(d); opts.push(d); }
  const order = hash(microId + "hook") % opts.length;
  return { opts: rotate(opts, order), correct: (opts.length - order) % opts.length };
}

export function placementOptions(q: number): { opts: string[]; correct: number; word: W } {
  const zh = PLACEMENT_WORDS[q];
  const word = ALL_WORDS.find((w) => w[0] === zh) ?? [zh, "", "?"];
  const pool: string[] = [];
  const seen = new Set<string>([word[2].toLowerCase()]);
  for (const x of ALL_WORDS) {
    if (x[0] === zh) continue;
    const k = x[2].toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    pool.push(x[2]);
  }
  return { ...shuffleOpts(word[2], pickN(pool, N_OPTS - 1, "pl" + q), zh + "o"), word };
}
