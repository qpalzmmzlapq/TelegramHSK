// src/options.ts — детерминированные варианты ответов (4 варианта) и дистракторы.
// Чистые функции: используются ботом и валидатором, от сети/FSM не зависят.
import { hash, rotate, pickN } from "./ui.js";
import { MICRO, WORD_INDEX, ALL_WORDS, type W } from "./data/bot/curriculum.js";
import { PLACEMENT_WORDS } from "./data/bot/lessons_content.js";
import { GRAMMAR_EX, tokenizeZh } from "./content.js";
import { basicSelfCheck } from "./selfcheck.js";

export const N_OPTS = 4;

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

/** Словарный вопрос «как по-русски»: перевод правильного слова + 3 дистрактора из базы. */
export function wordOptions(refId: string): { opts: string[]; correct: number } {
  const w = WORD_INDEX[refId];
  if (!w) return { opts: ["—", "—", "—", "—"], correct: 0 };
  const pool: string[] = [];
  const seen = new Set<string>([w[2].toLowerCase()]);
  for (const x of ALL_WORDS) {
    const k = x[2].toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    pool.push(x[2]);
  }
  return shuffleOpts(w[2], pickN(pool, N_OPTS - 1, refId + "d"), refId);
}

/** Варианты иероглифами: «как по-китайски: …?». refId — без префикса «w». */
export function wordOptionsZh(refId: string): { opts: string[]; correct: number } {
  const w = WORD_INDEX["w" + refId] ?? WORD_INDEX[refId];
  if (!w) return { opts: ["—", "—", "—", "—"], correct: 0 };
  const pool = ALL_WORDS.filter((x) => x[0] !== w[0] && x[2] !== w[2]).map((x) => x[0]);
  const uniq = [...new Set(pool)];
  return shuffleOpts(w[0], pickN(uniq, N_OPTS - 1, refId + "zh"), refId + "z");
}

/** Вопрос «какое предложение правильное?»: correct + 3 wrong из grammarEx урока (4 варианта). */
export function grammarOptions(refId: string): { opts: string[]; correct: number } {
  const ex = GRAMMAR_EX[refId];
  if (!ex) return { opts: ["—", "—", "—", "—"], correct: 0 };
  return shuffleOpts(ex.correct, ex.wrong.slice(0, N_OPTS - 1), refId);
}

/** SELF: синхронная проверка L1–L4 (без ИИ). */
export function selfAccepts(aZh: string, allowedZh: string[], input: string): boolean {
  const known = new Set<string>([...allowedZh, ...(tokenizeZh(aZh) ?? [])]);
  return basicSelfCheck(input, { q_ru: "", q_zh: aZh, a_zh: aZh, a_ru: "", accepts: [aZh] }, known).accepted;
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

/** Функциональные слова не проверяем матчингом (их объясняет NOTES). */
const NON_CONTENT = new Set(["没有", "和", "也", "都", "还", "再", "太", "很", "不"]);
export const isFunctionalWord = (w: W): boolean => NON_CONTENT.has(w[0]) || /частиц|суффикс/.test(w[2]);

/** WORDS-матчинг: ≤3 контентных слова, детерминированно первые 3 по порядку. */
export function wordMatchItems(m: { words: W[] }): W[] {
  return m.words.filter((w) => !isFunctionalWord(w) && w[0] !== "没有").slice(0, 3);
}

/** Все слова базы (для дистракторов), без повторов по иероглифу. */
export const ALL_WORDS_UNIQ: W[] = [...new Map(MICRO.flatMap((m) => m.words).map((w) => [w[0], w])).values()];
