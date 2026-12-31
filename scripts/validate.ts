// scripts/validate.ts — статическая проверка контента (npm run validate)
// 1) все 30 микро-уроков: dialogue(4 цели) / listening(3) / builder(3) / homework(>=2)
// 2) каждый CJK-токен входит в allowedUpTo(microId) (жадная сегментация)
// 3) correct_index в диапазоне, builder: tokens 4..6, answer = перестановка tokens
// 4) POOLS не пустые
import { MICRO, allowedUpTo } from "../src/data/bot/curriculum.js";
import { CONTENT, GOALS, PLACEMENT_WORDS, TONE_PY, GRAMMAR_EX } from "../src/data/bot/lessons_content.js";
import { POOLS } from "../src/data/bot/copy.js";

const errors: string[] = [];
const err = (m: string) => errors.push(m);

const isCJK = (ch: string) => /[\u3400-\u9fff\uf900-\ufaff]/.test(ch);

/** Жадная (forward-max) сегментация CJK-текста по словарю. null — если не вся строка разложена. */
function segment(zh: string, words: Set<string>, maxLen: number, ctx: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < zh.length) {
    const ch = zh[i];
    if (!isCJK(ch)) { i++; continue; }
    let matched = false;
    for (let len = Math.min(maxLen, zh.length - i); len >= 1; len--) {
      const w = zh.slice(i, i + len);
      if (words.has(w)) { out.push(w); i += len; matched = true; break; }
    }
    if (!matched) {
      err(`${ctx}: сегментация не удалась в "${zh}" (символ "${ch}" на поз. ${i})`);
      return null;
    }
  }
  return out;
}

const sameMultiset = (a: string[], b: string[]) => {
  if (a.length !== b.length) return false;
  const sa = [...a].sort(), sb = [...b].sort();
  return sa.every((x, i) => x === sb[i]);
};

let wordCount = 0;
for (const m of MICRO) {
  const id = m.id;
  const c = CONTENT[id];
  if (!c) { err(`${id}: нет контента`); continue; }
  const allowed = allowedUpTo(id);
  const words = new Set(allowed.words.map((w) => w.zh));
  const maxLen = Math.max(1, ...[...words].map((w) => w.length));

  // dialogue
  for (const goal of GOALS) {
    const lines = c.dialogue[goal];
    if (!Array.isArray(lines)) { err(`${id}: dialogue.${goal} отсутствует`); continue; }
    if (lines.length < 4 || lines.length > 8) err(`${id}: dialogue.${goal} — ${lines.length} реплик (нужно 4–8)`);
    lines.forEach((l, i) => {
      if (!l.speaker || !l.zh || !l.py || !l.ru) err(`${id}: dialogue.${goal}[${i}] пустые поля`);
      if (l.zh && segment(l.zh, words, maxLen, `${id} dialogue.${goal}[${i}]`) === null) { /* err внутри */ }
      if (l.py && /[\u3400-\u9fff]/.test(l.py)) err(`${id}: dialogue.${goal}[${i}] py содержит иероглифы`);
    });
  }

  // listening
  if (!Array.isArray(c.listening) || c.listening.length < 3) err(`${id}: listening — нужно 3+`);
  c.listening.forEach((it, i) => {
    if (it.options_ru.length !== 4) err(`${id}: listening[${i}] — вариантов ${it.options_ru.length} (нужно 4)`);
    if (it.correct_index < 0 || it.correct_index >= it.options_ru.length) err(`${id}: listening[${i}] correct_index вне диапазона`);
    if (segment(it.audio_zh, words, maxLen, `${id} listening[${i}]`) === null) { /* err внутри */ }
  });

  // builder
  if (!Array.isArray(c.builder) || c.builder.length < 3) err(`${id}: builder — нужно 3+`);
  const gIds = new Set(m.grammar.map((g) => g.id));
  c.builder.forEach((it, i) => {
    if (it.tokens.length < 3 || it.tokens.length > 6) err(`${id}: builder[${i}] — токенов ${it.tokens.length} (нужно 3–6)`);
    if (!sameMultiset(it.tokens, it.answer)) err(`${id}: builder[${i}] answer != перестановка tokens`);
    it.tokens.forEach((t) => { if (!words.has(t)) err(`${id}: builder[${i}] токен "${t}" вне allowedUpTo`); });
    if (!gIds.has(it.g)) err(`${id}: builder[${i}] g="${it.g}" не относится к уроку`);
  });

  // homework
  if (!Array.isArray(c.homework) || c.homework.length < 2) err(`${id}: homework — нужно 2+`);
  c.homework.forEach((it, i) => {
    if (!it.ru || !it.expected_zh || !it.expected_py) err(`${id}: homework[${i}] пустые поля`);
    if (it.expected_zh && segment(it.expected_zh, words, maxLen, `${id} homework[${i}]`) === null) { /* err внутри */ }
  });

  // grammarEx: на каждую грамматику урока + объяснение в curriculum
  for (const g of m.grammar) {
    if (!g.explain || g.explain.trim().length < 40) err(`${id}: ${g.id} — нет объяснения правила (explain)`);
    const ex = GRAMMAR_EX[g.id];
    if (!ex) { err(`${id}: нет grammarEx для ${g.id}`); continue; }
    if (ex.wrong.length !== 3) err(`${id}: ${g.id} wrong — ${ex.wrong.length} (нужно 3)`);
    if (ex.wrong.includes(ex.correct)) err(`${id}: ${g.id} wrong дублирует correct`);
    if (segment(ex.correct, words, maxLen, `${id} grammarEx ${g.id} correct`) === null) { /* err внутри */ }
    ex.wrong.forEach((w, wi) => { if (segment(w, words, maxLen, `${id} grammarEx ${g.id} wrong[${wi}]`) === null) { /* err внутри */ } });
  }

  wordCount += m.words.length;
}

// placement-слова — из L01–L04
{
  const base = new Set(allowedUpTo("L04b").words.map((w) => w.zh));
  for (const w of PLACEMENT_WORDS) if (!base.has(w)) err(`placement: "${w}" вне L01–L04`);
  if (PLACEMENT_WORDS.length !== 8) err(`placement: слов ${PLACEMENT_WORDS.length} (нужно 8)`);
  if (TONE_PY.length !== 4) err(`TONE_PY: ${TONE_PY.length} (нужно 4)`);
}

// POOLS
for (const [k, pool] of Object.entries(POOLS)) {
  if (!Array.isArray(pool) || pool.length < 1) { err(`POOLS.${k} пуст`); continue; }
  pool.forEach((s, i) => { if (!s.trim()) err(`POOLS.${k}[${i}] пустая строка`); });
}

if (errors.length > 0) {
  console.error(`VALIDATE FAIL: ${errors.length} ошибок`);
  for (const e of errors.slice(0, 60)) console.error(" - " + e);
  if (errors.length > 60) console.error(` ... ещё ${errors.length - 60}`);
  process.exit(1);
}
console.log(`VALIDATE OK: уроков ${MICRO.length}, слов в базе ${wordCount}, POOLS ключей ${Object.keys(POOLS).length}`);
process.exit(0);
