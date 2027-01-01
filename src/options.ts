// src/options.ts — варианты ответов (4), дистракторы, форматы WORDS-интерактива.
import { hash, rotate, pickN } from "./ui.js";
import { MICRO, WORD_INDEX, ALL_WORDS, type W } from "./data/bot/curriculum.js";
import { PACK_WORDS } from "./data/bot/goal_packs.js";
import { GRAMMAR_EX, tokenizeZh } from "./content.js";
import { basicSelfCheck } from "./selfcheck.js";

export const N_OPTS = 4;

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

export const wordFull = (w: [string, string, string]): string => `${w[1]} (${w[0]}) — ${w[2]}`;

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

export function wordOptionsZh(refId: string): { opts: string[]; correct: number } {
  const w = WORD_INDEX["w" + refId] ?? WORD_INDEX[refId];
  if (!w) return { opts: ["—", "—", "—", "—"], correct: 0 };
  const pool = ALL_WORDS.filter((x) => x[0] !== w[0] && x[2] !== w[2]).map((x) => x[0]);
  return shuffleOpts(w[0], pickN([...new Set(pool)], N_OPTS - 1, refId + "zh"), refId + "z");
}

export function grammarOptions(refId: string): { opts: string[]; correct: number } {
  const ex = GRAMMAR_EX[refId];
  if (!ex) return { opts: ["—", "—", "—", "—"], correct: 0 };
  return shuffleOpts(ex.correct, ex.wrong.slice(0, N_OPTS - 1), refId);
}

/** Bonus-слово (source="bonus", вне curriculum): zh/py/ru из goal_packs. */
export function bonusWord(refId: string): { zh: string; py: string; ru: string } | null {
  const zh = refId.startsWith("w") ? refId.slice(1) : refId;
  return PACK_WORDS.find((x) => x.zh === zh) ?? null;
}

/** MCQ для bonus-слова: ru-значение + 3 дистрактора из всех пакетов. */
export function bonusWordOptions(refId: string): { opts: string[]; correct: number } | null {
  const b = bonusWord(refId);
  if (!b) return null;
  const pool = PACK_WORDS.filter((x) => x.zh !== b.zh && x.ru.toLowerCase() !== b.ru.toLowerCase()).map((x) => x.ru);
  return shuffleOpts(b.ru, pickN(pool, N_OPTS - 1, refId + "b"), refId + "b");
}

export function selfAccepts(aZh: string, allowedZh: string[], input: string): boolean {
  const known = new Set<string>([...allowedZh, ...(tokenizeZh(aZh) ?? [])]);
  return basicSelfCheck(input, { q_ru: "", q_zh: aZh, a_zh: aZh, a_ru: "", accepts: [aZh] }, known).accepted;
}

const FUNC = new Set(["吗", "吧", "呢", "的", "了", "们", "没有"]);
export const isFunctionalWord = (w: W): boolean => FUNC.has(w[0]) || /частиц|суффикс/.test(w[2]);

export function wordMatchItems(m: { words: W[] }): W[] {
  return m.words.filter((w) => !isFunctionalWord(w) && w[0] !== "没有").slice(0, 2);
}

export const ALL_WORDS_UNIQ: W[] = [...new Map(MICRO.flatMap((m) => m.words).map((w) => [w[0], w])).values()];

export type WordTaskFormat = "zh_ru" | "ru_zh" | "audio_zh" | "odd";
export interface WordTask {
  format: WordTaskFormat;
  word: W;
  prompt_ru: string;
  options: string[];
  correct: number;
  /** для audio_zh — текст для аудио; для odd — правильный ответ "не из урока" */
  audioText?: string;
}

/** Интерактив по словам урока: ≤2 задания, формат чередуется по id урока;
 *  ≥1 закрытая аудио-задача (3.5/4.5) — если ротация её не дала, последнее заменяем на audio_zh. */
export function wordTasks(microId: string, m: { words: W[] }): WordTask[] {
  const items = wordMatchItems(m);
  const formats: WordTaskFormat[] = ["zh_ru", "ru_zh", "audio_zh", "odd"];
  const baseFmt = hash(microId + "wf") % formats.length;
  const mk = (w: W, fmt: WordTaskFormat): WordTask => {
    if (fmt === "zh_ru") {
      const o = wordOptions("w" + w[0]);
      return { format: fmt, word: w, prompt_ru: `Что значит «${w[0]}» (${w[1]})?`, options: o.opts, correct: o.correct };
    }
    if (fmt === "ru_zh") {
      const o = wordOptionsZh(w[0]);
      return { format: fmt, word: w, prompt_ru: `Как по-китайски: «${w[2]}»?`, options: o.opts, correct: o.correct };
    }
    if (fmt === "audio_zh") {
      const o = wordOptionsZh(w[0]);
      return { format: fmt, word: w, prompt_ru: `Послушай и выбери иероглифы (${w[2]}):`, options: o.opts, correct: o.correct, audioText: w[0] };
    }
    // odd: 3 значения слов урока + 1 лишнее (не из урока)
    const others = ALL_WORDS_UNIQ.filter((x) => x[2] !== w[2] && !m.words.some((mw) => mw[2] === x[2]));
    const oddWord = pickN(others, 1, microId + "odd" + w[0])[0] ?? ["没有", "méiyǒu", "не иметь"];
    const correctRu = oddWord[2];
    const pool: string[] = [];
    for (const x of [...m.words.map((mw) => mw[2]), ...ALL_WORDS_UNIQ.map((mw) => mw[2])]) {
      if (x !== correctRu && !pool.includes(x)) pool.push(x);
      if (pool.length >= 3) break;
    }
    const { opts, correct } = shuffleOpts(correctRu, pool, microId + "odd" + w[0]);
    return { format: fmt, word: w, prompt_ru: "Какое значение НЕ из этого урока?", options: opts, correct };
  };
  const tasks = items.map((w, i) => mk(w, formats[(baseFmt + i) % formats.length]));
  if (!tasks.some((t) => t.format === "audio_zh" && t.audioText)) tasks[tasks.length - 1] = mk(items[tasks.length - 1], "audio_zh");
  return tasks;
}
