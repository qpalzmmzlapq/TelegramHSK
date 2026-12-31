// scripts/validate.ts — статическая проверка контента (npm run validate)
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

// Запрещённый метаязык (правило 4).
const META = /эллиптическ|V-не-V|сущ\.\/мест|语气助词|"有"字句|（[0-9]）/;

let wordCount = 0;
for (const m of MICRO) {
  const id = m.id;
  const c = CONTENT[id];
  if (!c) { err(`${id}: нет контента`); continue; }
  const allowed = allowedUpTo(id);
  const words = new Set(allowed.words.map((w) => w.zh));
  const maxLen = Math.max(1, ...[...words].map((w) => w.length));

  // 8e: запрет метаязыка в заголовках/объяснениях правил
  for (const g of m.grammar) {
    for (const f of [g.zh, g.ru, g.explain]) {
      if (META.test(f)) err(`${id}: ${g.id} содержит метаязык: "${f.slice(0, 60)}"`);
    }
    if (!g.explain || g.explain.trim().length < 15) err(`${id}: ${g.id} — слишком короткое объяснение`);
    const ex = GRAMMAR_EX[g.id];
    if (!ex) { err(`${id}: нет grammarEx для ${g.id}`); continue; }
    if (ex.wrong.length !== 3) err(`${id}: ${g.id} wrong — ${ex.wrong.length} (нужно 3)`);
    if (ex.wrong.includes(ex.correct)) err(`${id}: ${g.id} wrong дублирует correct`);
    if (segment(ex.correct, words, maxLen, `${id} grammarEx ${g.id} correct`) === null) { /* err внутри */ }
    ex.wrong.forEach((w, wi) => { if (segment(w, words, maxLen, `${id} grammarEx ${g.id} wrong[${wi}]`) === null) { /* err внутри */ } });
  }

  // situation + self
  if (!c.situation || !c.situation.trim()) err(`${id}: нет situation`);
  if (!c.self || !c.self.q_zh || !c.self.q_ru || !c.self.a_zh || !c.self.a_ru) err(`${id}: self не заполнен`);
  if (c.self?.a_zh && segment(c.self.a_zh, words, maxLen, `${id} self.a_zh`) === null) { /* err внутри */ }

  // dialogue (4 цели)
  const gIds = new Set(m.grammar.map((g) => g.id));
  let unionZh = "";
  for (const goal of GOALS) {
    const lines = c.dialogue[goal];
    if (!Array.isArray(lines)) { err(`${id}: dialogue.${goal} отсутствует`); continue; }
    if (lines.length < 4 || lines.length > 8) err(`${id}: dialogue.${goal} — ${lines.length} реплик (нужно 4–8)`);
    unionZh += lines.map((l) => l.zh).join("");
    lines.forEach((l, i) => {
      if (!l.speaker || !l.zh || !l.py || !l.ru) err(`${id}: dialogue.${goal}[${i}] пустые поля`);
      if (l.zh && segment(l.zh, words, maxLen, `${id} dialogue.${goal}[${i}]`) === null) { /* err внутри */ }
      if (l.py && /[\u3400-\u9fff]/.test(l.py)) err(`${id}: dialogue.${goal}[${i}] py содержит иероглифы`);
    });
  }
  // 8c: все слова урока используются где-то в уроке (диалог ∪ builder ∪ примеры ∪ self)
  const allContentZh = [unionZh, m.title_zh, c.self.q_zh, c.self.a_zh,
    c.builder.map((b) => b.answer.join("")).join(""),
    c.grammarEx.map((e) => e.correct + e.wrong.join("")).join("")].join("");
  for (const [zh] of m.words) {
    if (!allContentZh.includes(zh)) err(`${id}: слово "${zh}" не встречается в уроке`);
  }
  // 8a: заголовочная фраза встречается в диалоге
  if (!unionZh.includes(m.title_zh)) err(`${id}: диалоги не содержат заголовок "${m.title_zh}"`);

  // builder (продукция)
  if (!Array.isArray(c.builder) || c.builder.length < 3) err(`${id}: builder — нужно 3+`);
  c.builder.forEach((it, i) => {
    if (it.tokens.length < 3 || it.tokens.length > 6) err(`${id}: builder[${i}] — токенов ${it.tokens.length} (нужно 3–6)`);
    if (!sameMultiset(it.tokens, it.answer)) err(`${id}: builder[${i}] answer != перестановка tokens`);
    it.tokens.forEach((t) => { if (!words.has(t)) err(`${id}: builder[${i}] токен "${t}" вне allowedUpTo`); });
    if (!gIds.has(it.g)) err(`${id}: builder[${i}] g="${it.g}" не относится к уроку`);
  });
  // 8d: ≥1 продукция на правило
  for (const g of m.grammar) {
    if (!c.builder.some((b) => b.g === g.id)) err(`${id}: нет продукции (builder) для правила ${g.id}`);
  }
  // 8a: заголовок собирается builder-токенами (все иероглифы заголовка ⊆ иероглифов какого-то builder)
  const titleChars = [...m.title_zh].filter(isCJK);
  const buildable = c.builder.some((b) => {
    const tokChars = new Set([...b.tokens.join("")].filter(isCJK));
    return titleChars.every((ch) => tokChars.has(ch));
  });
  if (!buildable) err(`${id}: заголовок "${m.title_zh}" не собирается из builder`);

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
  for (const e of errors.slice(0, 100)) console.error(" - " + e);
  if (errors.length > 100) console.error(` ... ещё ${errors.length - 100}`);
  process.exit(1);
}
console.log(`VALIDATE OK: уроков ${MICRO.length}, слов в базе ${wordCount}, POOLS ключей ${Object.keys(POOLS).length}`);
process.exit(0);
