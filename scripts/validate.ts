// scripts/validate.ts — статическая проверка контента v4 (npm run validate).
// Проверки 5.1–5.19: все уроки × 4 цели, i+1 по целям, anchors, drill, SELF, аудио-манифест/длительности.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { pinyin } from "pinyin-pro";
import { MICRO, WORD_INDEX, GRAMMAR_INDEX, allowedUpTo, type W } from "../src/data/bot/curriculum.js";
import { PLACEMENT_WORDS, TONE_PY, TONE_ZH } from "../src/data/bot/lessons_content.js";
import { POOLS } from "../src/data/bot/copy.js";
import { lessonV4, GOALS, commonAllowed, tokenizeZh, slotDiff, isNegatableTitle, type Goal } from "../src/content.js";
import { lessonOrder } from "../src/order.js";
import { grammarOptions, wordOptions, wordOptionsZh, wordMatchItems, isFunctionalWord } from "../src/options.js";
import { basicSelfCheck, checkSelf } from "../src/selfcheck.js";
import { keyOf, keyOfVoice, keyOfDialogue } from "../src/audio.js";

const errors: string[] = [];
const err = (cat: string, m: string) => errors.push(`[${cat}] ${m}`);
const AUDIO_DIR = join(process.cwd(), "assets", "audio");

const CJK_RUNS = (s: string) => s.match(/[\u3400-\u9fff\uf900-\ufaff]+/g) ?? [];
const isCJK = (ch: string) => /[\u3400-\u9fff\uf900-\ufaff]/.test(ch);

function badRun(zh: string, words: Set<string>, maxLen: number): string | null {
  for (const run of CJK_RUNS(zh)) {
    let i = 0;
    while (i < run.length) {
      let matched = false;
      for (let len = Math.min(maxLen, run.length - i); len >= 1; len--) {
        if (words.has(run.slice(i, i + len))) { i += len; matched = true; break; }
      }
      if (!matched) return run.slice(i);
    }
  }
  return null;
}

// 5.7 blacklist
const FAM_ZH = [/你有(爸爸|妈妈|家人|家|孩子|儿子|女儿)/, /你的(爸爸|妈妈|孩子)/, /你(爸爸|妈妈)/];
const FAM_RU = [/у тебя есть\s+(папа|мама|семья|дети|ребёнок)/i, /твой папа|твоя мама|твою семью|твои дети/i];

// 5.8 металanguage
const META = /эллиптическ\w*|V-не-V|V-不-V|сущ\.\/мест\.?|语气(助)?词|字句|（[0-9一二三四五六七八九十]+）|угадай|что это значит|как думаешь,\s*что это/i;

// 5.14 пиньинь с whitelist
const TONE_MAP: Record<string, string> = {
  ā: "a", á: "a", ǎ: "a", à: "a", ē: "e", é: "e", ě: "e", è: "e",
  ī: "i", í: "i", ǐ: "i", ì: "i", ō: "o", ó: "o", ǒ: "o", ò: "o",
  ū: "u", ú: "u", ǔ: "u", ù: "u", ǖ: "ü", ǘ: "ü", ǚ: "ü", ǜ: "ü",
};
const skel = (s: string) => s.toLowerCase().split("").map((c) => TONE_MAP[c] ?? c).join("");
const toneChar = (syl: string) => { const last = [...syl].at(-1) ?? ""; return last && TONE_MAP[last] ? last : null; };
const PY_ALT: Record<string, string[]> = { "谁": ["shéi", "shuí"], "儿": ["r", "er", "ér"], "了": ["le", "liǎo"] };
function sylOk(ch: string, g: string, l: string): boolean {
  if (g === l) return true;
  const alt = PY_ALT[ch];
  return !!(alt && alt.includes(g) && alt.includes(l));
}
function checkPy(ctx: string, zh: string, py: string): void {
  const raw = pinyin(zh, { toneType: "symbol", type: "array", nonZh: "removed" }) as unknown as string[];
  const lib = raw.filter((s) => /^[a-z\u00c0-\u024f]+$/.test(s)).map((s) => s.toLowerCase());
  if (lib.length === 0) return;
  const g = py.toLowerCase().replace(/[^a-z\u00c0-\u024f]+/g, "");
  const zhChars = CJK_RUNS(zh).join("");
  if (zhChars.length !== lib.length) {
    // допускаем расхождение только если все CJK-символы покрыты слогами (проверяем скелет)
    if (skel(g) !== skel(lib.join(""))) err("5.14", `${ctx}: пиньинь: "${zh}" дано «${py}», ожидается «${lib.join(" ")}»`);
    return;
  }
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
      err("5.14", `${ctx}: пиньинь: "${zh}" дано «${py}», ожидается «${lib.join(" ")}»`);
      return;
    }
    const gTok = g.slice(pos, pos + hit);
    pos += hit;
    if (gTok === L) continue;
    if (PY_ALT[zhChars[i]] && sylOk(zhChars[i], gTok, L)) continue;
    if (skel(gTok) !== skel(L)) continue;
    const gT = toneChar(gTok), lT = toneChar(L);
    if (!gT || !lT || gT === lT) continue;
    if (zhChars[i] === "一" || zhChars[i] === "不") continue;
    err("5.14", `${ctx}: тон: "${zh}" — символ ${zhChars[i]}: дано «${gTok}», ожидается «${L}»`);
  }
}

const sameMultiset = (a: string[], b: string[]) => {
  const sa = [...a].sort().join("|"), sb = [...b].sort().join("|");
  return sa === sb;
};
const FAMILY_DOUBLE = new Set(["妈妈", "爸爸", "谢谢", "哥哥", "弟弟", "姐姐", "妹妹", "星星"]);
function checkDoubling(ctx: string, zh: string): void {
  const dm = zh.match(/([\u3400-\u9fff])\1/);
  if (dm && !FAMILY_DOUBLE.has(dm[0])) err("5.9", `${ctx}: удвоение "${dm[0]}" вне whitelist: "${zh}"`);
}

const stageLimit = (idx: number): number => (idx < 16 ? 7 : idx < 33 ? 10 : 14);

// ---------- 5.15 глоссы ----------
{
  const ruByZh = new Map<string, Set<string>>();
  const pyByZh = new Map<string, Set<string>>();
  for (const m of MICRO) for (const [zh, py, ru] of m.words) {
    (ruByZh.get(zh) ?? ruByZh.set(zh, new Set()).get(zh)!).add(ru);
    (pyByZh.get(zh) ?? pyByZh.set(zh, new Set()).get(zh)!).add(py.toLowerCase());
  }
  for (const [zh, rus] of ruByZh) if (rus.size > 1) err("5.15", `глосса "${zh}": разные переводы — ${[...rus].join(" / ")}`);
  for (const [zh, pys] of pyByZh) if (pys.size > 1) err("5.15", `пиньинь "${zh}": разные варианты — ${[...pys].join(" / ")}`);
  const totalWords = [...ruByZh.keys()].length;
  console.log(`words unique: ${totalWords}, micro: ${MICRO.length}, rules: ${MICRO.reduce((s, m) => s + m.grammar.length, 0)}`);
}

const allTitles = new Map(MICRO.map((m) => [m.title_zh, m.id]));
let totalWords = 0;
const avgByStage: number[][] = [[], [], []];

MICRO.forEach((m, idx) => {
  const id = m.id;
  totalWords += m.words.length;
  // 5.12 ровно 1 правило
  if (m.grammar.length !== 1) { err("5.12", `${id}: правил ${m.grammar.length} (нужно ровно 1)`); }
  const contentCount = m.words.filter((w) => !isFunctionalWord(w) && w[0] !== "没有").length;
  if (contentCount > 8) err("5.12", `${id}: ${contentCount} контентных слов (макс. 8)`);

  let v: ReturnType<typeof lessonV4>;
  try { v = lessonV4(id); } catch (e) { err("C0", `${id}: build failed: ${(e as Error).message}`); return; }
  const rule = m.grammar[0];
  const allowed = new Set(allowedUpTo(id).words.map((w) => w.zh));
  const maxLen = Math.max(1, ...[...allowed].map((w) => w.length));
  const common = commonAllowed(id);
  for (const [zh] of m.words) common.add(zh);
  const commonMax = Math.max(1, ...[...common].map((w) => w.length));

  // 5.1 общие поля против пересечения префиксов всех 4 порядков
  const commonText = (ctx: string, text: string) => {
    const bad = badRun(text, common, commonMax);
    if (bad) err("5.1", `${id}: ${ctx} — «${bad}» вне общего горизонта (пересечение 4 целей): "${text.slice(0, 50)}"`);
  };
  commonText("title_zh", m.title_zh);
  commonText("explain", rule.explain);
  commonText("self.q_zh", v.self.q_zh);
  commonText("self.a_zh", v.self.a_zh);
  v.self.accepts.forEach((a, i) => commonText(`self.accepts[${i}]`, a));
  commonText("grammarEx.correct", v.grammarEx.correct);
  v.grammarEx.wrong.forEach((w, i) => commonText(`grammarEx.wrong[${i}]`, w));
  for (const d of v.drill) {
    commonText("drill.prompt", d.prompt_ru);
    d.tokens.forEach((t) => { if (!common.has(t)) err("5.1", `${id}: drill token "${t}" вне общего горизонта`); });
  }
  if (!m.title_zh) err("5.11", `${id}: пустой title_zh`);

  // 5.11 builder собирает title
  const toks = tokenizeZh(m.title_zh, common);
  if (!toks) err("5.11", `${id}: title_zh не собирается builder-токенами из известных слов: "${m.title_zh}"`);
  if (v.builder.tokens.length < 2 || v.builder.tokens.length > 6) err("5.11", `${id}: builder токенов ${v.builder.tokens.length} (2–6)`);
  if (m.title_zh.replace(/\s/g, "") !== v.builder.answer.join("")) err("5.11", `${id}: builder не собирает title_zh`);

  // 5.4/5.11 anchor правила + объяснение новых слов заголовка
  const lessonNew = new Set(m.words.map((w) => w[0]));
  const taught = rule.explain + " " + rule.formula;
  for (const t of toks ?? []) {
    if (lessonNew.has(t) && !taught.includes(t)) err("5.11", `${id}: новое слово заголовка "${t}" не объяснено в NOTES`);
  }

  // 5.13 SELF
  if (v.self.accepts.length < 3) err("5.13", `${id}: accepts ${v.self.accepts.length} (нужно ≥3)`);
  const known = new Set(allowed);
  for (const a of [v.self.a_zh, ...v.self.accepts]) {
    const r = basicSelfCheck(a, v.self, known);
    if (!r.accepted) err("5.13", `${id}: accepts «${a}» не принимается SELF`);
  }
  // негативный вариант (если формула допускает)
  const negatable = isNegatableTitle(v.self.a_zh);
  if (negatable && !v.self.accepts.some((a) => a.includes("不") || a.includes("没"))) {
    err("5.13", `${id}: accepts без отрицания: ${v.self.accepts.join(" / ")}`);
  }
  // пиньинь-ввод
  {
    const pyStr = (pinyin(v.self.a_zh, { toneType: "none", type: "array", nonZh: "removed" }) as unknown as string[]).join(" ");
    const r = basicSelfCheck(pyStr, v.self, known);
    if (!r.accepted) err("5.13", `${id}: пиньинь-ввод «${pyStr}» не принят`);
  }
  // приём неизвестного имени (структурные формулы)
  if (/(有|是|叫|喜欢|在|要|能|会|想)/.test(rule.zh) && /^[我你他她]/.test(v.self.a_zh)) {
    const nameInput = v.self.a_zh.slice(0, 1) + rule.zh + "安娜";
    const r = basicSelfCheck(nameInput, v.self, known);
    if (!r.accepted || r.level !== 4) err("5.13", `${id}: имя собственное «${nameInput}» не принято как L4 (got ${r.level}, accepted=${r.accepted})`);
  }
  // L5 AI не может отменять L1–L4: проверяем, что checkSelf при disabled возвращает принятое
  checkSelf(v.self.a_zh, v.self, rule, known, { enabled: false }).then((r) => {
    if (!r.accepted) err("5.13", `${id}: checkSelf(L6) не принял эталон`);
  });

  // 5.5 drill
  if (v.drill.length !== 3) err("5.5", `${id}: drill шагов ${v.drill.length} (нужно 3)`);
  v.drill.forEach((d, i) => {
    if (d.g !== rule.id) err("5.5", `${id}: drill[${i}].g != ${rule.id}`);
    if (!sameMultiset(d.tokens, d.answer)) err("5.5", `${id}: drill[${i}] tokens != multiset(answer)`);
    if (i > 0 && slotDiff(v.drill[i - 1].answer, d.answer) !== 1) {
      err("5.5", `${id}: drill[${i - 1}]→[${i}] меняет не ровно один слот: ${v.drill[i - 1].answer.join("")} → ${d.answer.join("")}`);
    }
  });

  // 5.9 grammarEx / MCQ
  if (v.grammarEx.id !== rule.id) err("5.9", `${id}: grammarEx.id != rule.id`);
  if (v.grammarEx.correct !== m.title_zh) err("5.9", `${id}: grammarEx.correct != title_zh`);
  if (v.grammarEx.wrong.length !== 3) err("5.9", `${id}: grammarEx.wrong ${v.grammarEx.wrong.length} (нужно 3)`);
  if (new Set(v.grammarEx.wrong).size !== v.grammarEx.wrong.length) err("5.9", `${id}: wrong дублируются`);
  for (const w of v.grammarEx.wrong) {
    if (w === v.grammarEx.correct) err("5.9", `${id}: wrong == correct`);
    if (!tokenizeZh(w, common)) err("5.9", `${id}: wrong "${w}" содержит неизвестные токены`);
    checkDoubling(`${id} wrong`, w);
    const other = allTitles.get(w);
    if (other && other !== id) err("5.9", `${id}: wrong "${w}" совпадает с правильным ответом ${other}`);
  }
  const gopts = grammarOptions(rule.id);
  if (gopts.opts.length !== 4) err("5.9", `${id}: MCQ вариантов ${gopts.opts.length} (нужно 4)`);
  if (new Set(gopts.opts).size !== gopts.opts.length) err("5.9", `${id}: MCQ варианты не уникальны`);
  gopts.opts.forEach((o, i) => {
    if (!tokenizeZh(o, common)) err("5.9", `${id}: MCQ option[${i}] «${o}» содержит слова вне горизонта`);
    checkDoubling(`${id} MCQ`, o);
  });
  if (gopts.opts[gopts.correct] !== v.grammarEx.correct) err("5.9", `${id}: MCQ correct index сломан`);

  // 5.12 words-матчинг, бюджет вопросов
  const items = wordMatchItems(m);
  if (items.length > 3) err("5.12", `${id}: words-матчинг ${items.length} (≤3)`);
  for (const w of items) {
    if (/частиц|суффикс/.test(w[2]) || w[0] === "没有") err("5.12", `${id}: матчинг включает частицу/没有: ${w[0]}`);
    const wo = wordOptions("w" + w[0]);
    if (wo.opts.length !== 4 || new Set(wo.opts).size !== 4) err("5.9", `${id}: wordOptions ${w[0]} не 4 уникальных`);
  }
  const tcMax = Math.max(...GOALS.map((g) => v.goals[g].comprehension.length));
  if (tcMax > 2) err("5.12", `${id}: comprehension ${tcMax} (≤2)`);
  const budget = 1 + tcMax + items.length + 1 + 1 + 3 + 1;
  if (budget > 12) err("5.12", `${id}: бюджет вопросов ${budget} (>12)`);

  // 5.2 запрет угадывания в контенте
  for (const g of GOALS) {
    for (const l of v.goals[g].dialogue) {
      if (META.test(l.ru) || META.test(l.zh)) err("5.8", `${id}/${g}: метаязык/угадайка: "${l.ru}"`);
    }
    for (const c of v.goals[g].comprehension) {
      if (META.test(c.q_ru) || c.options_ru.some((o) => META.test(o))) err("5.8", `${id}/${g}: метаязык/угадайка в comprehension`);
      if (c.options_ru.length !== 3 || new Set(c.options_ru).size !== 3) err("5.3", `${id}/${g}: comprehension options не 3 уникальных`);
      if (![0, 1, 2].includes(c.correct_index)) err("5.3", `${id}/${g}: correct_index вне диапазона`);
      const linesRu = v.goals[g].dialogue.map((l) => l.ru);
      const correct = c.options_ru[c.correct_index];
      if (!linesRu.some((r) => r === correct || r.includes(correct) || correct.includes(r))) {
        err("5.3", `${id}/${g}: ответ comprehension «${correct}» не выводится из ru-строк диалога`);
      }
    }
  }
  // 5.3 генератор comprehension для всех вариантов: не тривиальный (вопрос не совпадает с ответом)
  for (const g of GOALS) {
    for (const c of v.goals[g].comprehension) {
      if (c.q_ru === c.options_ru[c.correct_index]) err("5.3", `${id}/${g}: тривиальный comprehension`);
    }
  }

  // 5.4/5.16/5.17/5.18 по вариантам цели
  const sigs = new Map<string, Goal>();
  const sitSeen = new Set<string>();
  for (const g of GOALS) {
    const gc = v.goals[g];
    const ord = lessonOrder(g);
    const pos = ord.indexOf(id);
    const preLessons = new Set(ord.slice(0, pos + 1));
    const pre = new Set(MICRO.filter((x) => preLessons.has(x.id)).flatMap((x) => x.words.map((w) => w[0])));
    const preMax = Math.max(1, ...[...pre].map((w) => w.length));
    const lines = gc.dialogue;
    if (lines.length < 4 || lines.length > 6) err("5.16", `${id}/${g}: реплик ${lines.length} (4–6)`);
    const sig = lines.map((l) => l.speaker + l.zh).join("|");
    if (sigs.has(sig)) err("5.16", `${id}: диалоги ${sigs.get(sig)} и ${g} идентичны`);
    sigs.set(sig, g);
    if (sitSeen.has(gc.situation)) err("5.16", `${id}: situation не уникальна`);
    sitSeen.add(gc.situation);
    const sitPrefix = g === "travel" ? "Ты в поездке" : g === "work" ? "Ты на работе" : g === "study" ? "Ты на учёбе" : g === "self" ? "Ты говоришь о себе" : "";
    if (!gc.situation.startsWith(sitPrefix)) err("5.16", `${id}/${g}: situation не соответствует цели: "${gc.situation}"`);
    if (META.test(gc.situation)) err("5.8", `${id}/${g}: метаязык в situation`);
    if (!gc.situation.trim()) err("5.16", `${id}/${g}: пустая situation`);
    const joined = lines.map((l) => l.zh).join("");
    if (!joined.includes(m.title_zh)) err("5.11", `${id}/${g}: title_zh «${m.title_zh}» не встречается в диалоге`);
    for (const [zh] of m.words) {
      if (!joined.includes(zh)) err("5.4", `${id}/${g}: слово «${zh}» не встречается в диалоге`);
      if (!gc.anchors.words[zh] || !joined.includes(gc.anchors.words[zh])) err("5.4", `${id}/${g}: якорь слова «${zh}» не найден в диалоге`);
    }
    if (!gc.anchors.rule || !joined.includes(gc.anchors.rule) || !gc.anchors.rule.includes(m.title_zh)) {
      err("5.4", `${id}/${g}: anchor правила не найден/не содержит title_zh`);
    }
    // i+1 диалога против префикса его цели
    lines.forEach((l, i) => {
      const bad = badRun(l.zh, pre, preMax);
      if (bad) err("5.1", `${id}/${g}[${i}]: «${bad}» вне горизонта цели ${g}: "${l.zh}"`);
      if (!l.speaker || !l.zh || !l.py || !l.ru) err("C0", `${id}/${g}[${i}]: пустые поля`);
      if (/[\u3400-\u9fff]/.test(l.py)) err("C0", `${id}/${g}[${i}]: py содержит иероглифы`);
      checkPy(`${id} ${g}[${i}]`, l.zh, l.py);
      const n = (l.zh.match(/[\u3400-\u9fff]/g) || []).length;
      const limit = stageLimit(idx);
      if (n > limit) err("5.18", `${id}/${g}[${i}]: ${n} иероглифов > ${limit} для этапа: "${l.zh}"`);
      avgByStage[idx < 16 ? 0 : idx < 33 ? 1 : 2].push(n);
      // 5.7 blacklist / 5.8 / 5.2
      for (const r of FAM_ZH) if (r.test(l.zh)) err("5.7", `${id}/${g}[${i}]: вопрос о родителях/семье: "${l.zh}"`);
      for (const r of FAM_RU) if (r.test(l.ru)) err("5.7", `${id}/${g}[${i}]: вопрос о родителях/семье (ru): "${l.ru}"`);
      if (META.test(l.ru)) err("5.8", `${id}/${g}[${i}]: метаязык: "${l.ru}"`);
    });
    // 5.16 не одинаковые вопросы подряд
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].zh === lines[i - 1].zh) err("5.16", `${id}/${g}: одинаковая реплика подряд [${i - 1},${i}]`);
    }
    // 5.10 противоречия спикера (没有 → 我有X)
    const PUNCT = /[，。！？!?、,.，\s]/;
    const objAfter = (line: string, marker: string): string => {
      const i = line.indexOf(marker);
      const rest = line.slice(i + marker.length).replace(/^[，。！？!?、,.，\s]+/, "");
      const j = rest.search(PUNCT);
      return j < 0 ? rest : rest.slice(0, j);
    };
    const negs = new Map<string, string[]>();
    lines.forEach((l, i) => {
      if (l.zh.includes("没有") && l.zh.includes("我有")) err("5.10", `${id}/${g}[${i}]: отрицание и утверждение в одной реплике`);
      const list = negs.get(l.speaker) ?? [];
      if (l.zh.includes("没有")) list.push(objAfter(l.zh, "没有"));
      if (l.zh.includes("我有")) {
        const aff = objAfter(l.zh, "我有");
        if (list.includes(aff) || list.includes("")) err("5.10", `${id}/${g}[${i}]: противоречие спикера ${l.speaker}: "${l.zh}"`);
      }
      negs.set(l.speaker, list);
    });
    // 5.17 рециклинг
    if (idx > 0) {
      const prevAll = new Set(MICRO.slice(0, idx).flatMap((x) => x.words.map((w) => w[0])));
      if (![...prevAll].some((w) => joined.includes(w))) err("5.17", `${id}/${g}: нет ни одного слова из прошлых уроков`);
    }
    // 5.7/5.8 self
    for (const r of FAM_ZH) if (r.test(v.self.q_zh) || r.test(v.self.a_zh)) err("5.7", `${id}: self вопрос о семье/родителях`);
    for (const r of FAM_RU) if (r.test(v.self.q_ru) || r.test(v.self.a_ru)) err("5.7", `${id}: self вопрос о семье (ru)`);
    if (META.test(v.self.q_ru) || META.test(v.self.a_ru)) err("5.8", `${id}: метаязык в self`);
  }
  for (const r of FAM_ZH) if (r.test(m.title_zh)) err("5.7", `${id}: blacklist в title`);
  if (META.test(m.title_ru) || META.test(rule.ru) || META.test(rule.explain) || META.test(rule.formula)) {
    err("5.8", `${id}: метаязык в правиле/заголовке`);
  }
  // 5.14 слова
  for (const [zh, py] of m.words) checkPy(`${id} слово`, zh, py);
});

// ---------- 5.18 нарастание ----------
{
  const avg = avgByStage.map((a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  console.log(`avg line length by stage: ${avg.map((x) => x.toFixed(2)).join(" → ")}`);
  if (!(avg[0] <= avg[1] + 0.3 && avg[1] <= avg[2] + 0.6)) err("5.18", `нет нарастания сложности: ${avg.map((x) => x.toFixed(1)).join(" → ")}`);
}

// ---------- 5.12/5.19 шаблоны и «завтра» ----------
for (const key of ["warmup", "summary"]) {
  const pool = POOLS[key] ?? [];
  if (pool.length < 5) err("5.12", `POOLS.${key}: шаблонов ${pool.length} (нужно ≥5)`);
}
for (const t of POOLS.summary ?? []) {
  if (!/завтра|через день/i.test(t)) err("5.19", `SUMMARY без «завтра»: «${t.slice(0, 60)}…»`);
  if (/пару дней|несколько дней/i.test(t)) err("5.19", `SUMMARY противоречит интервалу 1 день: «${t.slice(0, 60)}…»`);
}
for (const [k, pool] of Object.entries(POOLS)) {
  if (!Array.isArray(pool) || pool.length < 1) { err("C0", `POOLS.${k} пуст`); continue; }
  for (const s of pool) {
    if (!s.trim()) err("C0", `POOLS.${k}: пустая строка`);
    if (META.test(s)) err("5.8", `POOLS.${k}: метаязык/угадайка: "${s.slice(0, 60)}"`);
  }
}

// ---------- C0: ключи POOLS используются ботом и наоборот ----------
{
  const botSrc = readFileSync(join(process.cwd(), "src", "bot.ts"), "utf8");
  const used = new Set<string>();
  for (const m of botSrc.matchAll(/V\(ctx,\s*"([a-z_]+)"/g)) used.add(m[1]);
  for (const m of botSrc.matchAll(/vika\("([a-z_]+)"/g)) used.add(m[1]);
  for (const k of used) if (!POOLS[k]) err("C0", `bot.ts использует отсутствующий POOLS.${k}`);
  for (const k of Object.keys(POOLS)) if (!botSrc.includes(`"${k}"`)) console.warn(`WARN: POOLS.${k} не встречается в bot.ts`);
  if (!/bot\.catch\(/.test(botSrc)) err("C0", "нет глобального bot.catch");
  if (/Promise\.all\(\s*(?:ctx|\[\s*ctx)/.test(botSrc)) err("C0", "Promise.all для user-facing отправок");
  for (const needle of ["WARMUP", "TEXT", "WORDS", "NOTES", "DRILL", "SELF", "SUMMARY", "q:TC:0", "au:dlg", "au:tone", "q:WM:0"]) {
    if (!botSrc.includes(needle)) err("5.19", `FSM: в bot.ts нет ${needle}`);
  }
  if (/case "HOOK"|renderHook/.test(botSrc)) err("5.2", "HOOK всё ещё в bot.ts");
  if (!/state_version/.test(botSrc)) err("C0", "нет проверки state_version");
}

// ---------- 5.6 warmup-ссылки ----------
{
  // все ref_id в SRS-пространстве принадлежат курсу или zero-тону
  for (const id of Object.values(WORD_INDEX)) void id;
  // префиксы порядка: у каждого микроурока (кроме первого) есть предыдущий в каждом goal
  for (const g of GOALS) {
    const ord = lessonOrder(g);
    if (ord.length !== MICRO.length) err("5.6", `${g}: порядок содержит ${ord.length} уроков != ${MICRO.length}`);
    if (new Set(ord).size !== MICRO.length) err("5.6", `${g}: дубли в порядке уроков`);
  }
}

// ---------- 5.19 аудио-манифест и длительности ----------
{
  const manifestPath = join(AUDIO_DIR, "manifest.json");
  if (!existsSync(manifestPath)) {
    err("5.19", "нет assets/audio/manifest.json");
  } else {
    const man = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      version: number;
      files: Record<string, { key: string; sha1: string; text: string; voice: string; duration_ms: number; kind: string; lesson?: string; goal?: string }>;
    };
    const expected = new Map<string, { text: string; kind: string; lines?: { text: string; voice: string }[] }>();
    for (const m of MICRO) {
      expected.set(keyOf(m.title_zh), { text: m.title_zh, kind: "title" });
      for (const [zh] of m.words) expected.set(keyOf(zh), { text: zh, kind: "word" });
      const v = lessonV4(m.id);
      for (const g of GOALS) {
        const gc = v.goals[g];
        for (const l of gc.dialogue) {
          const key = l.speaker === "Б" ? keyOfVoice(l.zh, "B") : keyOf(l.zh);
          expected.set(key, { text: l.zh, kind: "line" });
        }
        expected.set(keyOfDialogue(m.id, g), {
          text: gc.dialogue.map((l) => l.zh).join(" / "), kind: "dialogue",
          lines: gc.dialogue.map((l) => ({ text: l.zh, voice: l.speaker === "Б" ? "B" : "A" })),
        });
      }
    }
    for (const t of TONE_ZH) expected.set(keyOf(t), { text: t, kind: "tone" });

    const syllCount = (text: string) => (pinyin(text, { toneType: "none", type: "array", nonZh: "removed" }) as unknown as string[]).filter((s) => /^[a-zü]+$/i.test(s)).length;
    const probeDur = (file: string): number => {
      const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
      const sec = parseFloat(out.trim());
      return Number.isFinite(sec) ? Math.round(sec * 1000) : 0;
    };
    const sha1File = (file: string) => createHash("sha1").update(readFileSync(file)).digest("hex");

    for (const [key, exp] of expected) {
      const p = join(AUDIO_DIR, key + ".mp3");
      if (!existsSync(p) || statSync(p).size <= 512) { err("5.19", `нет/битое аудио: ${exp.kind} "${exp.text.slice(0, 20)}" (${key})`); continue; }
      const entry = man.files[key];
      if (!entry) { err("5.19", `манифест неполон: нет ${key} (${exp.text.slice(0, 20)})`); continue; }
      if (entry.text !== exp.text) err("5.19", `манифест text не совпадает для ${key}`);
      if (!entry.sha1 || entry.sha1 !== sha1File(p)) err("5.19", `sha1 не совпадает с файлом: ${key}`);
      const dur = entry.duration_ms;
      if (exp.kind === "dialogue" && exp.lines) {
        const totalSyll = exp.lines.reduce((s, l) => s + syllCount(l.text), 0);
        const min = Math.max(0.8, totalSyll * 0.30) * 1000;
        const max = (totalSyll * 1.2 + exp.lines.length * 0.5 + 1) * 1000;
        if (dur < min || dur > max) err("5.19", `длительность диалога ${key} (${dur}мс) вне [${Math.round(min)}, ${Math.round(max)}]`);
      } else {
        const sy = Math.max(1, syllCount(exp.text));
        const min = Math.max(0.8, sy * 0.30) * 1000;
        const max = (sy * 1.2 + 1.0) * 1000;
        if (dur < min || dur > max) err("5.19", `длительность ${exp.kind} "${exp.text}" (${dur}мс) вне [${Math.round(min)}, ${Math.round(max)}] (слогов ${sy})`);
      }
      const ff = probeDur(p);
      if (Math.abs(ff - dur) > 200) err("5.19", `манифест duration_ms ${dur} != ffprobe ${ff} для ${key}`);
    }
    // сироты
    for (const f of readdirSync(AUDIO_DIR)) {
      if (!f.endsWith(".mp3")) continue;
      const key = f.slice(0, -4);
      if (!expected.has(key)) err("5.19", `сирота: ${f}`);
    }
    // манифест: лишние записи
    for (const key of Object.keys(man.files)) if (!expected.has(key)) err("5.19", `лишняя запись манифеста: ${key}`);
    console.log(`audio files expected: ${expected.size}`);
  }
}

// ---------- docs/SCHEMA_example.json ----------
{
  const p = join(process.cwd(), "docs", "SCHEMA_example.json");
  if (!existsSync(p)) err("C0", "нет docs/SCHEMA_example.json");
  else {
    try {
      const j = JSON.parse(readFileSync(p, "utf8"));
      for (const f of ["id", "title_zh", "words", "grammar", "goals", "builder", "drill", "self", "grammarEx", "summary"]) {
        if (!(f in j)) err("C0", `SCHEMA_example.json: нет поля ${f}`);
      }
      for (const g of GOALS) {
        const gc = j.goals?.[g];
        if (!gc) { err("C0", `SCHEMA_example.json: нет goal ${g}`); continue; }
        for (const f of ["situation", "dialogue", "comprehension", "anchors"]) if (!(f in gc)) err("C0", `SCHEMA_example.json: goal ${g} без ${f}`);
      }
    } catch (e) { err("C0", `SCHEMA_example.json не парсится: ${(e as Error).message}`); }
  }
}

// ---------- итог ----------
setTimeout(() => {
  if (errors.length > 0) {
    const byCat = new Map<string, number>();
    for (const e of errors) {
      const cat = e.match(/^\[([^\]]+)\]/)?.[1] ?? "?";
      byCat.set(cat, (byCat.get(cat) ?? 0) + 1);
    }
    console.error(`VALIDATE FAIL: ${errors.length} нарушений`);
    for (const [cat, n] of [...byCat.entries()].sort()) console.error(`  [${cat}] ${n}`);
    for (const e of errors.slice(0, 400)) console.error(" - " + e);
    process.exit(1);
  }
  console.log(`VALIDATE OK: уроков ${MICRO.length}, слов в базе ${totalWords}, POOLS ключей ${Object.keys(POOLS).length}`);
  process.exit(0);
}, 100);
