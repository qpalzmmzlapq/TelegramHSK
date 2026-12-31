// scripts/validate.ts — статическая проверка контента (npm run validate)
// 15 проверок методической специи (C1–C15) + структурные (C0). Любое нарушение → exit 1.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { pinyin } from "pinyin-pro";
import { MICRO, allowedUpTo, type W } from "../src/data/bot/curriculum.js";
import { CONTENT, GOALS, PLACEMENT_WORDS, TONE_PY, TONE_ZH } from "../src/data/bot/lessons_content.js";
import { POOLS } from "../src/data/bot/copy.js";
import { selfAccepts } from "../src/options.js";

const errors: string[] = [];
const err = (cat: string, m: string) => errors.push(`[${cat}] ${m}`);

const isCJK = (ch: string) => /[\u3400-\u9fff\uf900-\ufaff]/.test(ch);
const CJK_RUNS = (s: string) => s.match(/[\u3400-\u9fff\uf900-\ufaff]+/g) ?? [];

/** Первый CJK-фрагмент, который не разлагается по словарю. null — всё разложилось. */
function badRun(zh: string, words: Set<string>, maxLen: number): string | null {
  for (const run of CJK_RUNS(zh)) {
    let i = 0;
    while (i < run.length) {
      let matched = false;
      for (let len = Math.min(maxLen, run.length - i); len >= 1; len--) {
        if (words.has(run.slice(i, i + len))) { i += len; matched = true; break; }
      }
      if (!matched) return run;
    }
  }
  return null;
}

/** Полная жадная сегментация CJK-по словарю. null — если хоть одно слово не найдено. */
function segment(zh: string, words: Set<string>, maxLen: number): string[] | null {
  const out: string[] = [];
  for (const run of CJK_RUNS(zh)) {
    let i = 0;
    while (i < run.length) {
      let matched = false;
      for (let len = Math.min(maxLen, run.length - i); len >= 1; len--) {
        if (words.has(run.slice(i, i + len))) { out.push(run.slice(i, i + len)); i += len; matched = true; break; }
      }
      if (!matched) return null;
    }
  }
  return out;
}

const sameMultiset = (a: string, b: string) => {
  const sa = [...a].sort().join(""), sb = [...b].sort().join("");
  return sa.length === sb.length && sa === sb;
};

const lev = (a: string, b: string): number => {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
};

// C2: чёрный список вопросов о родителях/семье пользователя.
const FAM_ZH = [/你有(爸爸|妈妈|家人|家)/, /你的(爸爸|妈妈)/, /你(爸爸|妈妈)/];
const FAM_RU = [/у тебя есть\s+(папа|мама|семья)/i, /твой папа|твоя мама|твою семью/i];

// C3: метаязык в user-facing строках.
const META = /эллиптическ\w*|V-не-V|V-不-V|сущ\.\/мест\.?|语气(助)?词|字句|（[0-9一二三四五六七八九十]+）/;

// C8: слова, не считающиеся контентной нагрузкой (частицы, связки, «не+有»).
const NON_CONTENT = new Set(["没有", "和", "也", "都", "还", "再", "太", "很", "不"]);
const isFunctional = (w: W) => NON_CONTENT.has(w[0]) || /частиц|суффикс/.test(w[2]);

// C10: пиньинь. White-list: сандхи 一/б и нейтральные тоны (символ тона только с одной стороны).
const TONE_MAP: Record<string, string> = {
  ā: "a", á: "a", ǎ: "a", à: "a",
  ē: "e", é: "e", ě: "e", è: "e",
  ī: "i", í: "i", ǐ: "i", ì: "i",
  ō: "o", ó: "o", ǒ: "o", ò: "o",
  ū: "u", ú: "u", ǔ: "u", ù: "u",
  ǖ: "ü", ǘ: "ü", ǚ: "ü", ǜ: "ü",
};
const skel = (s: string) => s.toLowerCase().split("").map((c) => TONE_MAP[c] ?? c).join("");
const toneChar = (syl: string) => {
  const last = [...syl].at(-1) ?? "";
  return last && TONE_MAP[last] ? last : null;
};
// C10: допустимые варианты чтения по иероглифу (в дополнение к точному совпадению).
const PY_ALT: Record<string, string[]> = {
  "谁": ["shéi", "shuí"],
  "儿": ["r", "er", "ér"],
  "了": ["le", "liǎo"],
};
function sylOk(ch: string, g: string, l: string): boolean {
  if (g === l) return true;
  const alt = PY_ALT[ch];
  if (alt && alt.includes(g) && alt.includes(l)) return true;
  return false;
}
function checkPy(ctx: string, zh: string, py: string): void {
  const raw = pinyin(zh, { toneType: "symbol", type: "array", nonZh: "removed" });
  // pinyin-pro оставляет CJK-пунктуацию отдельными «слогами» — отфильтровать
  const lib = raw.filter((s) => /^[a-z\u00c0-\u024f]+$/.test(s)).map((s) => s.toLowerCase());
  if (lib.length === 0) return;
  const g = py.toLowerCase().replace(/[^a-z\u00c0-\u024f]+/g, "");
  const zhChars = CJK_RUNS(zh).join("");
  if (zhChars.length !== lib.length) return; // нет CJK — не проверяем
  // Разбиваем данные пиньинь-слога по иероглифам: жадно берём кратчайший префикс,
  // чей скелет совпадает со скелетом словарного слога (или допустимый вариант).
  let pos = 0;
  for (let i = 0; i < lib.length; i++) {
    const L = lib[i];
    const lsk = skel(L);
    let hit = -1;
    for (let len = 1; len <= Math.min(g.length - pos, lsk.length + 2); len++) {
      const cand = g.slice(pos, pos + len);
      if (skel(cand) === lsk || sylOk(zhChars[i], cand, L)) { hit = len; break; }
    }
    if (hit < 0) {
      err("C10", `${ctx}: пиньинь: "${zh}" дано «${py}», ожидается «${lib.join("")}»`);
      return;
    }
    const gTok = g.slice(pos, pos + hit);
    pos += hit;
    if (gTok === L) continue;
    if (PY_ALT[zhChars[i]] && sylOk(zhChars[i], gTok, L)) continue; // белый список (шэй/эр/ле)
    if (skel(gTok) !== skel(L)) continue; // не должно произойти
    const gT = toneChar(gTok), lT = toneChar(L);
    if (!gT || !lT || gT === lT) continue; // нейтральный тон — white-list
    if (zhChars[i] === "一" || zhChars[i] === "不") continue; // сандхи — white-list
    err("C10", `${ctx}: тон: "${zh}" — символ ${zhChars[i]}: дано «${gTok}», ожидается «${L}»`);
  }
}

const AUDIO_DIR = join(process.cwd(), "assets", "audio");
const keyOf = (t: string) => createHash("sha1").update(t).digest("hex");
const keyB = (t: string) => createHash("sha1").update("B\u0000" + t).digest("hex");

let wordCount = 0;
MICRO.forEach((m, microIdx) => {
  const id = m.id;
  const c = CONTENT[id];
  if (!c) { err("C0", `${id}: нет контента`); return; }
  const allowed = allowedUpTo(id);
  const words = new Set(allowed.words.map((w) => w.zh));
  const maxLen = Math.max(1, ...[...words].map((w) => w.length));

  // ---------- C1: i+1 — только текущий урок + все предыдущие ----------
  const c1 = (ctx: string, text: string) => {
    const bad = badRun(text, words, maxLen);
    if (bad) err("C1", `${id}: ${ctx} — слово вне горизонта (урок + предыдущие): "${bad}"`);
  };
  c1("заголовок/HOOK", m.title_zh);
  for (const g of m.grammar) {
    if (g.zh && !words.has(g.zh)) err("C1", `${id}: ${g.id} — знак правила "${g.zh}" не в allowedUpTo`);
    c1(`объяснение ${g.id}`, g.explain);
  }
  if (c.self?.q_zh) c1("self.q_zh", c.self.q_zh);
  if (c.self?.a_zh) c1("self.a_zh", c.self.a_zh);
  for (const ex of c.grammarEx) {
    c1(`grammarEx ${ex.id} correct`, ex.correct);
    ex.wrong.forEach((w, wi) => c1(`grammarEx ${ex.id} wrong[${wi}]`, w));
  }
  for (const goal of GOALS) {
    for (const l of c.dialogue[goal] ?? []) c1(`диалог ${goal}`, l.zh);
  }

  // ---------- C2: чёрный список вопросов о родителях/семье ----------
  const fam = (ctx: string, zh: string, ru: string) => {
    for (const r of FAM_ZH) if (r.test(zh)) err("C2", `${id}: ${ctx} — вопрос о родителях/семье пользователя: "${zh}"`);
    for (const r of FAM_RU) if (r.test(ru)) err("C2", `${id}: ${ctx} — вопрос о родителях/семье (ru): "${ru}"`);
  };
  for (const goal of GOALS) for (const l of c.dialogue[goal] ?? []) fam(`диалог ${goal}`, l.zh, l.ru);
  fam("self", c.self?.q_zh ?? "", c.self?.q_ru ?? "");
  fam("self.a", c.self?.a_zh ?? "", c.self?.a_ru ?? "");
  fam("заголовок", m.title_zh, m.title_ru);
  fam("situation", "", c.situation ?? "");
  c.builder.forEach((b, i) => fam(`builder[${i}]`, b.tokens.join(""), b.prompt_ru));

  // ---------- C3: метаязык ----------
  const meta = (ctx: string, ...texts: (string | undefined)[]) => {
    for (const t of texts) if (t && META.test(t)) err("C3", `${id}: ${ctx} — метаязык: "${t.slice(0, 60)}"`);
  };
  meta("title_ru", m.title_ru);
  meta("situation", c.situation);
  for (const g of m.grammar) meta(`правило ${g.id}`, g.zh, g.ru, g.formula, g.explain);
  c.builder.forEach((b, i) => meta(`builder[${i}]`, b.prompt_ru));
  meta("self", c.self?.q_ru, c.self?.a_ru);
  for (const goal of GOALS) for (const l of c.dialogue[goal] ?? []) meta(`диалог ${goal} ru`, l.ru);

  // ---------- C5: дистракторы grammarEx ----------
  for (const g of m.grammar) {
    const exs = c.grammarEx.filter((e) => e.id === g.id);
    if (exs.length === 0) { err("C0", `${id}: нет grammarEx для ${g.id}`); continue; }
    if (exs.length > 1) err("C9", `${id}: ${g.id} — MCQ ${exs.length} шт (нужно ≤1)`);
    for (const ex of exs) {
      if (ex.wrong.length !== 3) err("C0", `${id}: ${g.id} wrong — ${ex.wrong.length} (нужно 3)`);
      if (ex.wrong.includes(ex.correct)) err("C5", `${id}: ${g.id} wrong дублирует correct`);
      if (new Set(ex.wrong).size !== ex.wrong.length) err("C5", `${id}: ${g.id} wrong — дубли внутри правила`);
      for (const w of ex.wrong) {
        const dm = w.match(/([\u3400-\u9fff])\1/);
        if (dm && !["妈", "爸", "谢"].includes(dm[1])) err("C5", `${id}: ${g.id} wrong "${w}" — удвоение "${dm[1]}${dm[1]}"`);
        if (!sameMultiset(w, ex.correct) && lev(w, ex.correct) > 1)
          err("C5", `${id}: ${g.id} wrong "${w}" — не похоже на реальную ошибку (correct: "${ex.correct}")`);
      }
    }
  }

  // ---------- C6: противоречие «没有 → 我有X» у одного спикера ----------
  const PUNCT = /[，。！？!?、,.，\s]/;
  const objAfter = (line: string, marker: string): string => {
    const i = line.indexOf(marker);
    const rest = line.slice(i + marker.length).replace(/^[，。！？!?、,.，\s]+/, "");
    const j = rest.search(PUNCT);
    return j < 0 ? rest : rest.slice(0, j);
  };
  for (const goal of GOALS) {
    const lines = c.dialogue[goal] ?? [];
    const negs = new Map<string, string[]>();
    lines.forEach((l, i) => {
      if (l.zh.includes("没有") && l.zh.includes("我有"))
        err("C6", `${id}: ${goal}[${i}] — отрицание и утверждение в одной реплике: "${l.zh}"`);
      const list = negs.get(l.speaker) ?? [];
      if (l.zh.includes("没有")) list.push(objAfter(l.zh, "没有")); // "" = голое 没有
      if (l.zh.includes("我有")) {
        const aff = objAfter(l.zh, "我有");
        if (list.includes(aff) || list.includes(""))
          err("C6", `${id}: ${goal}[${i}] — спикер ${l.speaker} сначала 没有, потом 我有${aff}: "${l.zh}"`);
      }
      negs.set(l.speaker, list);
    });
  }

  // ---------- C7: обещание заголовка научено в правилах ----------
  if (m.grammar.length > 0) {
    const t = segment(m.title_zh, words, maxLen);
    if (t) {
      const lessonNew = new Set(m.words.map((w) => w[0]));
      const taughtIn =
        m.grammar.map((g) => g.explain + " " + g.formula).join(" ") + " " +
        c.grammarEx.map((e) => e.correct + " " + e.wrong.join(" ")).join(" ");
      for (const nw of t) if (lessonNew.has(nw) && !taughtIn.includes(nw))
        err("C7", `${id}: слово заголовка "${nw}" не объяснено ни в одном правиле (explain/примеры)`);
    }
  }

  // ---------- C8: нагрузка ≤8 новых контентных слов ----------
  const contentCount = m.words.filter((w) => !isFunctional(w)).length;
  if (contentCount > 8) err("C8", `${id}: ${contentCount} контентных слов (макс. 8)`);
  wordCount += m.words.length;

  // ---------- C9: продукция на правило + SELF-варианты ----------
  for (const g of m.grammar) {
    const has = c.builder.some((b) => b.g === g.id) || (c.self?.a_zh?.includes(g.zh) ?? false);
    if (!has) err("C9", `${id}: нет продукции (builder/self) для правила ${g.id}`);
  }
  {
    const a = c.self?.a_zh ?? "";
    const variants = [a, a.split("").join(" ")];
    const pm = a.match(/^(.+?)(没有|有)(.*)$/);
    if (pm) {
      variants.push(a.includes("没有") ? a.replace("没有", "有") : a.replace("有", "没有"));
      const alt = m.words.map((w) => w[0]).find((w) => !NON_CONTENT.has(w) && w !== pm[3] && !a.includes(w));
      if (alt) variants.push(`${pm[1]}有${alt}`);
    }
    const need = pm ? 3 : 2;
    const okCount = variants.filter((v) => selfAccepts(a, allowed.words.map((w) => w.zh), v)).length;
    if (okCount < need)
      err("C9", `${id}: SELF принимает ${okCount}/${need} вариантов паттерна (a_zh="${a}")`);
  }

  // ---------- C0 (структура): situation/self/диалог/builder ----------
  if (!c.situation || !c.situation.trim()) err("C0", `${id}: нет situation`);
  if (!c.self || !c.self.q_zh || !c.self.q_ru || !c.self.a_zh || !c.self.a_ru) err("C0", `${id}: self не заполнен`);
  for (const g of m.grammar) {
    if (!g.explain || g.explain.trim().length < 15) err("C0", `${id}: ${g.id} — слишком короткое объяснение`);
  }
  const gIds = new Set(m.grammar.map((g) => g.id));
  let unionZh = "";
  for (const goal of GOALS) {
    const lines = c.dialogue[goal];
    if (!Array.isArray(lines)) { err("C0", `${id}: dialogue.${goal} отсутствует`); continue; }
    if (lines.length < 4 || lines.length > 8) err("C0", `${id}: dialogue.${goal} — ${lines.length} реплик (нужно 4–8)`);
    unionZh += lines.map((l) => l.zh).join("");
    lines.forEach((l, i) => {
      if (!l.speaker || !l.zh || !l.py || !l.ru) err("C0", `${id}: dialogue.${goal}[${i}] пустые поля`);
      if (l.py && /[\u3400-\u9fff]/.test(l.py)) err("C0", `${id}: dialogue.${goal}[${i}] py содержит иероглифы`);
      checkPy(`${id} диалог ${goal}[${i}]`, l.zh, l.py);
    });
  }
  // все слова урока используются где-то в уроке
  const allContentZh = [unionZh, m.title_zh, c.self.q_zh, c.self.a_zh,
    c.builder.map((b) => b.answer.join("")).join(""),
    c.grammarEx.map((e) => e.correct + e.wrong.join("")).join("")].join("");
  for (const [zh] of m.words) if (!allContentZh.includes(zh)) err("C0", `${id}: слово "${zh}" не встречается в уроке`);
  // заголовочная фраза — в диалоге
  if (!unionZh.includes(m.title_zh)) err("C0", `${id}: диалоги не содержат заголовок "${m.title_zh}"`);
  // builder
  c.builder.forEach((it, i) => {
    if (it.tokens.length < 2 || it.tokens.length > 6) err("C0", `${id}: builder[${i}] — токенов ${it.tokens.length} (нужно 2–6)`);
    if (!sameMultiset(it.tokens.join(""), it.answer.join(""))) err("C0", `${id}: builder[${i}] answer != перестановка tokens`);
    it.tokens.forEach((t) => { if (!words.has(t)) err("C0", `${id}: builder[${i}] токен "${t}" вне allowedUpTo`); });
    if (!gIds.has(it.g)) err("C0", `${id}: builder[${i}] g="${it.g}" не относится к уроку`);
  });

  // ---------- C10: пиньинь слов урока ----------
  for (const [zh, py] of m.words) checkPy(`${id} слово`, zh, py);

  // ---------- C12: варианты целей ----------
  const sig = (lines: { speaker: string; zh: string }[]) => lines.map((l) => l.speaker + l.zh).join("|");
  const seen = new Map<string, string>();
  for (const goal of GOALS) {
    const s = sig(c.dialogue[goal] ?? []);
    const prev = seen.get(s);
    if (prev) err("C12", `${id}: диалоги ${prev} и ${goal} идентичны`);
    seen.set(s, goal);
  }
  if (/показываешь(другу|подруге)?\s*фото/i.test(c.situation ?? ""))
    err("C12", `${id}: situation не соответствует цели: "${c.situation}"`);

  // ---------- C13: рециклинг — ≥1 слово из прошлых уроков в каждом диалоге ----------
  if (microIdx > 0) {
    const prev = new Set(MICRO.slice(0, microIdx).flatMap((x) => x.words.map((w) => w[0])));
    for (const goal of GOALS) {
      const joined = (c.dialogue[goal] ?? []).map((l) => l.zh).join("");
      if (![...prev].some((w) => joined.includes(w)))
        err("C13", `${id}: ${goal} — ни одного слова из прошлых уроков в диалоге`);
    }
  }
});

// ---------- C4: HOOK-спойлер ----------
for (const t of POOLS.hook) {
  if (t.includes("{ru}"))
    err("C4", `POOLS.hook — шаблон содержит {ru}, вопрос-догадка спойлерит перевод: "${t.slice(0, 70)}"`);
}
for (const m of MICRO) {
  for (const t of POOLS.hook) {
    const rendered = t.replaceAll("{title}", m.title_zh).replaceAll("{ru}", m.title_ru);
    if (/(угадай|что это значит|что значит)/i.test(rendered) && rendered.includes(m.title_ru))
      err("C4", `${m.id}: HOOK — текст вопроса содержит перевод заголовка "${m.title_ru}"`);
  }
}

// ---------- C10: глобальные пиньинь-наборы ----------
for (let i = 0; i < TONE_PY.length; i++) {
  // TONE_PY — пиньинь без иероглифов: сверяем, что он соответствует TONE_ZH (ма в 4 тонах)
  const lib = pinyin(TONE_ZH[i], { toneType: "symbol", type: "array", nonZh: "removed" }).join("");
  if (lib.toLowerCase() !== TONE_PY[i].toLowerCase())
    err("C10", `TONE: TONE_PY[${i}]="${TONE_PY[i]}" ≠ TONE_ZH "${TONE_ZH[i]}" (${lib})`);
}

// ---------- C11: глоссы — одно слово = один перевод по всему курсу ----------
{
  const ruByZh = new Map<string, Set<string>>();
  const pyByZh = new Map<string, Set<string>>();
  for (const m of MICRO)
    for (const [zh, py, ru] of m.words) {
      (ruByZh.get(zh) ?? ruByZh.set(zh, new Set()).get(zh)!).add(ru);
      (pyByZh.get(zh) ?? pyByZh.set(zh, new Set()).get(zh)!).add(py.toLowerCase());
    }
  for (const [zh, rus] of ruByZh)
    if (rus.size > 1) err("C11", `глосса "${zh}": разные переводы — ${[...rus].join(" / ")}`);
  for (const [zh, pys] of pyByZh)
    if (pys.size > 1) err("C11", `пиньинь "${zh}": разные варианты — ${[...pys].join(" / ")}`);
}

// ---------- C14: аудио-манифест ----------
{
  const expected = new Set<string>();
  for (const m of MICRO) {
    expected.add(keyOf(m.title_zh));
    for (const [zh] of m.words) expected.add(keyOf(zh));
    const c = CONTENT[m.id];
    if (!c) continue;
    for (const goal of GOALS)
      for (const l of c.dialogue[goal] ?? [])
        expected.add(l.speaker === "Б" ? keyB(l.zh) : keyOf(l.zh));
  }
  for (const t of TONE_ZH) expected.add(keyOf(t));
  let missing = 0, orphans = 0;
  for (const k of expected) {
    const p = join(AUDIO_DIR, k + ".mp3");
    if (!existsSync(p) || statSync(p).size <= 512) { err("C14", `нет аудио: ключ ${k}`); missing++; }
  }
  for (const f of readdirSync(AUDIO_DIR)) {
    if (!f.endsWith(".mp3")) continue;
    if (!expected.has(f.slice(0, -4))) { err("C14", `сирота: ${f}`); orphans++; }
  }
}

// ---------- C15: SUMMARY ↔ первый интервал SRS (1 день) ----------
for (const t of POOLS.summary) {
  if (!/завтра|через день/i.test(t))
    err("C15", `SUMMARY: «${t.slice(0, 70)}…» — нет «завтра» (первый интервал SRS = 1 день)`);
  if (/пару дней|несколько дней/i.test(t))
    err("C15", `SUMMARY: «${t.slice(0, 70)}…» — «пару дней» противоречит первому интервалу (1 день)`);
}

// ---------- C0 (структура): placement / POOLS ----------
{
  const base = new Set(allowedUpTo("L04b").words.map((w) => w.zh));
  for (const w of PLACEMENT_WORDS) if (!base.has(w)) err("C0", `placement: "${w}" вне L01–L04`);
  if (PLACEMENT_WORDS.length !== 8) err("C0", `placement: слов ${PLACEMENT_WORDS.length} (нужно 8)`);
  if (TONE_PY.length !== 4) err("C0", `TONE_PY: ${TONE_PY.length} (нужно 4)`);
}
for (const [k, pool] of Object.entries(POOLS)) {
  if (!Array.isArray(pool) || pool.length < 1) { err("C0", `POOLS.${k} пуст`); continue; }
  pool.forEach((s, i) => { if (!s.trim()) err("C0", `POOLS.${k}[${i}] пустая строка`); });
  for (const s of pool) if (META.test(s)) err("C3", `POOLS.${k}[${pool.indexOf(s)}] — метаязык: "${s.slice(0, 60)}"`);
}

// ---------- отчёт ----------
if (errors.length > 0) {
  const byCat = new Map<string, number>();
  for (const e of errors) {
    const cat = e.match(/^\[(\w+)\]/)?.[1] ?? "?";
    byCat.set(cat, (byCat.get(cat) ?? 0) + 1);
  }
  console.error(`VALIDATE FAIL: ${errors.length} нарушений`);
  for (const [cat, n] of [...byCat.entries()].sort()) console.error(`  [${cat}] ${n}`);
  for (const e of errors) console.error(" - " + e);
  process.exit(1);
}
console.log(`VALIDATE OK: уроков ${MICRO.length}, слов в базе ${wordCount}, POOLS ключей ${Object.keys(POOLS).length}`);
process.exit(0);
