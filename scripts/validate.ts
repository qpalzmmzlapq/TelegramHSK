// scripts/validate.ts — валидатор контента v8 (npm run validate).
// 4.1–4.7 (наследие v7): i+1-горизонт, substantiality, запреты, stage1,
// drill/ролевая/SI/words-аудио, packs, один диалог на урок.
// Блок 5 (5.1–5.8): 5.1 покрытие плана (order ⊇ все микро, modes full|fast);
// 5.2 каст (карточки, PROPER-имена, местоимения/род, продолжительность, ≥60% диалогов,
//   SELF-роль = каст); 5.3 event-дуга (setup/twist/resolution, tip_ru; остальное — 4.2/4.3/7.14);
// 5.4 i+1-якоря (4.1/7.4/7.12: слова в диалоге, якорь правила, title=builder, 5–8 слов, 1 правило);
// 5.5 задания (бюджет ≤12, open-book MCQ ≤1, «Собери: Собери:», ZH-фидбек→RU; остальное 4.5/7.8/7.9/7.13);
// 5.6 пиньин (все zh↔py через pinyin-pro, сандхи 不/一 + whitelist нейтрального,
//   глоссарий 1 слово = 1 перевод + POS); 5.7 аудио-манифест (советы не озвучиваются,
//   duration ≥max(0.8с, слогов×0.30с), оба голоса + целый трек, сироты=0,
//   пакеты озвучены, packs∩curriculum=∅); 5.8 placement_bank (refs, options 4/уникальны/
//   непустые, ответ выводим через explanation, уровни последовательны).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { pinyin } from "pinyin-pro";
import { MICRO, WORD_INDEX, ALL_ZH, selfKnown, PROPER, POS_MAP } from "../src/data/bot/curriculum.js";
import { HSK30_L1_FORMS, HSK30_L1_DEFERRED, hskTokenizable } from "../src/data/bot/hsk30_l1.js";
import { POOLS } from "../src/data/bot/copy.js";
import { CAST, CAST_BY_KEY } from "../src/data/bot/cast.js";
import { lessonV5, commonAllowed, tokenizeZh, slotDiff, negVariant } from "../src/content.js";
import { lessonOrder } from "../src/order.js";
import { grammarOptions, wordTasks, isFunctionalWord } from "../src/options.js";
import { basicSelfCheck, checkSelf } from "../src/selfcheck.js";
import { hasComponents } from "../src/data/bot/components.js";
import { PLACEMENT_BANK } from "../src/data/bot/placement_bank.js";
import { PACK_WORDS, GOAL_PACKS } from "../src/data/bot/goal_packs.js";
import { validateBankItem, newCanonicalPlan, migratePlanToV8 } from "../src/onboarding.js";
import { keyOf, keyOfVoice, keyOfDialogue } from "../src/audio.js";

const errors: string[] = [];
const err = (c: string, m: string) => errors.push(`[${c}] ${m}`);
const AUDIO_DIR = join(process.cwd(), "assets", "audio");
const CJK = (s: string) => s.match(/[\u3400-\u9fff\uf900-\ufaff]+/g) ?? [];
function badRun(zh: string, words: Set<string>, maxLen: number): string | null {
  for (const run of CJK(zh)) {
    let i = 0;
    while (i < run.length) {
      let ok = false;
      for (let len = Math.min(maxLen, run.length - i); len >= 1; len--) if (words.has(run.slice(i, i + len))) { i += len; ok = true; break; }
      if (!ok) return run.slice(i);
    }
  }
  return null;
}
const FAM_ZH = [/你有(爸爸|妈妈|家人|家|孩子|儿子|女儿)/, /你的(爸爸|妈妈|孩子)/, /你(爸爸|妈妈)/];
const FAM_RU = [/у тебя есть\s+(папа|мама|семья|дети|ребёнок)/i, /твой папа|твоя мама|твою семью|твои дети/i];
const META = /эллиптическ\w*|V-не-V|V-不-V|сущ\.\/мест\.?|语气(助)?词|（[0-9一二三四五六七八九十]+）|угадай|что это значит|как думаешь,\s*что это/i;
const TONE_MAP_FULL: Record<string, string> = { ā: "a", á: "a", ǎ: "a", à: "a", ē: "e", é: "e", ě: "e", è: "e", ī: "i", í: "i", ǐ: "i", ì: "i", ō: "o", ó: "o", ǒ: "o", ò: "o", ū: "u", ú: "u", ǔ: "u", ù: "u", "\u01d6": "ü", "\u01d8": "ü", "\u01da": "ü", "\u01dc": "ü" };
const skel = (s: string) => s.toLowerCase().split("").map((c) => TONE_MAP_FULL[c] ?? c).join("");
const tchar = (s: string) => { const l = [...s].at(-1) ?? ""; return l && TONE_MAP_FULL[l] ? l : null; };
const PY_ALT: Record<string, string[]> = { "谁": ["shéi", "shuí"], "儿": ["r", "er", "ér"], "了": ["le", "liǎo"] };
function checkPy(ctx: string, zh: string, py: string): void {
  const lib = (pinyin(zh, { toneType: "symbol", type: "array", nonZh: "removed" }) as unknown as string[]).filter((s) => /^[a-z\u00c0-\u024f]+$/.test(s)).map((s) => s.toLowerCase());
  if (!lib.length) return;
  const g = py.toLowerCase().replace(/[^a-z\u00c0-\u024f]+/g, "");
  const chars = CJK(zh).join("");
  if (chars.length !== lib.length) { if (skel(g) !== skel(lib.join(""))) err("7.14", `${ctx}: пиньинь "${zh}": дано «${py}», ждём «${lib.join(" ")}»`); return; }
  let pos = 0;
  for (const i of lib.keys()) {
    const L = lib[i], lsk = skel(L);
    let hit = -1;
    for (let len = 1; len <= Math.min(g.length - pos, lsk.length + 2); len++) {
      const cand = g.slice(pos, pos + len);
      if (skel(cand) === lsk || (PY_ALT[chars[i]]?.includes(cand) && PY_ALT[chars[i]]?.includes(L))) { hit = len; break; }
    }
    if (hit < 0) { err("7.14", `${ctx}: пиньинь "${zh}": дано «${py}», ждём «${lib.join(" ")}»`); return; }
    const gt = g.slice(pos, pos + hit); pos += hit;
    if (gt === L || (PY_ALT[chars[i]]?.includes(gt) && PY_ALT[chars[i]]?.includes(L))) continue;
    if (skel(gt) !== skel(L)) continue;
    const a = tchar(gt), b = tchar(L);
    // 5.6: сандхи 不/一 ПРОВЕРЯЕТСЯ — pinyin-pro применяет сандхи в контексте
    // (不是 → bú shì, 一个 → yí gè). Neutrальный тон — whitelist: нет тонового
    // знака в даном/ожидаемом слоге → сравнение пропускается (плюс PY_ALT:
    // 儿 r/er/ér, 了 le/liǎo).
    if (!a || !b || a === b) continue;
    err("7.14", `${ctx}: тон "${zh}" (${chars[i]}): дано «${gt}», ждём «${L}»`);
  }
}
const sameMs = (a: string[], b: string[]) => [...a].sort().join("|") === [...b].sort().join("|");
const DOUBLE_OK = new Set(["妈妈", "爸爸", "谢谢", "哥哥", "弟弟", "姐姐", "妹妹"]);
const stageLim = (i: number) => (i < 17 ? 7 : i < 34 ? 10 : 14);
// 4.2: длина диалога по третям курса (51 микро: 0–16 / 17–34 / 35–50)
const stageLines = (i: number): [number, number] => (i < 17 ? [5, 7] : i < 34 ? [7, 9] : [9, 12]);
// 4.2: живые реакции. В curriculum нет междометий (а/哦/哇 — вне i+1), поэтому реакция =
// либо междометий из REACT (для расширения словаря), либо КОРОткая восклицательная
// реплика, целиком построенная из известных слов, с оценочным корнем (好/很好/太好了/…).
const REACT = /哦|哎呀|哇|哈哈|嗯嗯|真的|太好了|不错|厉害|好呀|好哇|真巧|有意思|好极了|棒|惊讶|没想到|啊|呀|咦|噢|嘿|哟/;
const REACT_WORDS = ["好", "很好", "好的", "太好了", "真的", "对", "可以"];
const isReactLine = (zh: string, known: Set<string>, maxLen: number): boolean => {
  if (zh.length > 8) return false;
  if (REACT.test(zh)) return true;
  if (!/[！!]$/.test(zh)) return false;
  const n = (zh.match(/[\u3400-\u9fff]/g) ?? []).length;
  if (n > 4) return false;
  if (!REACT_WORDS.some((w) => zh.includes(w))) return false;
  return badRun(zh, known, maxLen) === null;
};

// глоссы
{
  const ru = new Map<string, Set<string>>(), py = new Map<string, Set<string>>();
  for (const m of MICRO) for (const [zh, p, r] of m.words) {
    (ru.get(zh) ?? ru.set(zh, new Set()).get(zh)!).add(r);
    (py.get(zh) ?? py.set(zh, new Set()).get(zh)!).add(p.toLowerCase());
  }
  for (const [zh, s] of ru) if (s.size > 1) err("7.14", `глосса ${zh}: ${[...s].join("/")}`);
  for (const [zh, s] of py) if (s.size > 1) err("7.14", `пиньинь ${zh}: ${[...s].join("/")}`);
  console.log(`micro: ${MICRO.length}, words: ${ru.size}, rules: ${MICRO.reduce((s, m) => s + m.grammar.length, 0)}`);
}
const ownerOf = new Map<string, number>();
MICRO.forEach((m, i) => { for (const [zh] of m.words) if (!ownerOf.has(zh)) ownerOf.set(zh, i); });
const titles = new Map(MICRO.map((m) => [m.title_zh, m.id]));
// Блок 4: исключение из recycle-проверки ПРЕДЫДУЩЕГО урока — в этих micro слова
// предыдущего урока не встраиваются в 1-слотовой drill-шаг от заголовка
// (L05a: 星期+число не принимает 两/半/孩子/…; L05c: 会+действие не принимает
// даты L05b; L14a: 坐了飞机 не сочетает кухню L13c). Там рециклируются более
// ранние слова (их покрывает общий interleaving-чек в drill-секции).
const DRILL_RECYCLE_EXEMPT = new Set(["L05a", "L05c", "L14a"]);
const avgByStage: number[][] = [[], [], []];
const newChars = new Set<string>(), seenChars = new Set<string>();
let totalWords = 0;

const isQ = (zh: string) => /？|\?$/.test(zh) || /什么|谁|哪|多少|怎么|几(个|岁|点)/.test(zh);
const FUNC_WORDS = new Set(["吗", "吧", "呢", "的", "了", "们", "没有"]);

MICRO.forEach((m, idx) => {
  const id = m.id;
  totalWords += m.words.length;
  if (m.grammar.length !== 1) err("7.12", `${id}: правил ${m.grammar.length}`);
  const cc = m.words.filter((w) => !isFunctionalWord(w) && w[0] !== "没有").length;
  if (cc < 5 || cc > 8) err("7.12", `${id}: контентных слов ${cc} (5–8)`);
  for (const [zh] of m.words) for (const ch of zh) if (/[\u3400-\u9fff]/.test(ch)) { if (!seenChars.has(ch)) newChars.add(ch); seenChars.add(ch); }
  let v: ReturnType<typeof lessonV5>;
  try { v = lessonV5(id); } catch (e) { err("C0", `${id}: build: ${(e as Error).message}`); return; }
  const rule = m.grammar[0];
  const common = commonAllowed(id);
  for (const [zh] of m.words) common.add(zh);
  const cmax = Math.max(1, ...[...common].map((w) => w.length));
  const ctext = (ctx: string, t: string) => { const b = badRun(t, common, cmax); if (b) err("4.1", `${id}: ${ctx} — «${b}» вне горизонта: "${t.slice(0, 50)}"`); };
  ctext("title", m.title_zh); ctext("explain", rule.explain); ctext("builder", v.builder.answer.join(""));
  for (const d of v.drill) ctext("drill", d.answer.join(""));
  ctext("grammarEx", v.grammarEx.correct); v.grammarEx.wrong.forEach((w) => ctext("wrong", w));
  ctext("si", v.si.stimulus_zh); ctext("self", v.self.a_zh);
  const toks = tokenizeZh(m.title_zh, common);
  if (!toks) err("7.12", `${id}: title не токенизируется`);
  if (v.builder.tokens.length < 2 || v.builder.tokens.length > 6) err("7.12", `${id}: builder токенов ${v.builder.tokens.length}`);
  if (v.builder.answer.join("") !== m.title_zh.replace(/\s/g, "")) err("7.12", `${id}: builder != title`);
  const lessonNew = new Set(m.words.map((w) => w[0]));
  for (const t of toks ?? []) if (lessonNew.has(t) && !(rule.explain + rule.formula).includes(t)) err("7.12", `${id}: слово заголовка ${t} не объяснено`);
  // noticing / words / drill
  if (v.noticing.options_ru.length !== 3 || new Set(v.noticing.options_ru).size !== 3) err("7.7", `${id}: noticing не 3`);
  if (META.test(v.noticing.q_ru) || v.noticing.options_ru.some((o) => META.test(o))) err("7.8", `${id}: метаязык noticing`);
  const wt = wordTasks(id, m);
  if (wt.length > 2 || wt.length < 1) err("7.7", `${id}: wordTasks ${wt.length}`);
  for (const t of wt) {
    if (isFunctionalWord(t.word) || t.word[0] === "没有") err("7.7", `${id}: матчинг частицы/没有`);
    if (t.options.length !== 4 || new Set(t.options).size !== 4) err("7.9", `${id}: word options не 4`);
  }
  // 3.5/4.5: ≥1 закрытая аудио-задача в WORDS
  if (!wt.some((t) => t.format === "audio_zh" && t.audioText)) err("4.5", `${id}: в WORDS нет аудио-задачи`);
  // 5.5: WORDS — open-book MCQ ≤1 (audio_zh = закрытая задача)
  if (wt.filter((t) => t.format !== "audio_zh").length > 1) err("5.5", `${id}: в WORDS open-book MCQ >1`);
  // 5.5: бюджет full-урока — ≤12 интерактивных вопросов (2 говорения SELF — отдельно);
  // fast-урок (detail→SI→DRILL→SELF) — ≤8.
  {
    const fullQ = 1 /*warmup*/ + 1 /*stage1*/ + 1 /*gist*/ + v.text.comprehension.length /*detail*/
      + wt.length /*words*/ + 1 /*noticing*/ + 1 /*builder*/ + 1 /*si*/ + v.drill.length /*drill*/;
    if (fullQ > 12) err("5.5", `${id}: бюджет ${fullQ} >12 интерактивных вопросов (full)`);
    const fastQ = 1 /*detail*/ + 1 /*si*/ + v.drill.length /*drill*/ + 2 /*self говорения*/;
    if (fastQ > 8) err("5.5", `${id}: fast-бюджет ${fastQ} >8`);
  }
  // 5.5: «Собери: Собери:» — UI сам добавляет «🧩 Собери:»/«Собери фразу:», prompt не дублирует
  if (/собери/i.test(v.builder.prompt_ru)) err("5.5", `${id}: builder prompt «${v.builder.prompt_ru}» дублирует «Собери»`);
  if (v.drill.length < 2 || v.drill.length > 3) err("7.5", `${id}: drill шагов ${v.drill.length}`);
  // 4.5: prompt_ru drill — уникальные цели шагов
  {
    const prompts = v.drill.map((d) => d.prompt_ru);
    if (new Set(prompts).size !== prompts.length) err("4.5", `${id}: drill prompt_ru дублируются`);
  }
  // drill
  for (let i = 0; i < v.drill.length; i++) {
    const d = v.drill[i];
    if (d.g !== rule.id) err("7.5", `${id}: drill g`);
    if (!sameMs(d.tokens, d.answer)) err("7.5", `${id}: drill tokens`);
    if (i > 0 && slotDiff(v.drill[i - 1].answer, d.answer) !== 1) err("7.5", `${id}: drill шаг меняет не 1 слот`);
  }
  if (v.drill.length >= 2) {
    const last = v.drill[v.drill.length - 1], prev = v.drill[v.drill.length - 2].answer;
    if (last.answer.join("") === v.builder.answer.join("")) err("7.5", `${id}: финал drill == builder`);
    if (last.kind !== "transform") err("7.5", `${id}: финал drill не transform`);
    const neg = (t: string[]) => t.includes("不") || t.includes("没有");
    const q = (t: string[]) => ["吗", "呢", "吧"].includes(t[t.length - 1]);
    const QWD = ["什么", "谁", "哪", "哪里", "哪儿", "多少", "怎么", "怎么样", "几", "哪个", "哪些"];
    const qw = (t: string[]) => t.some((x) => QWD.includes(x));
    const particleChanged = ["吗", "呢", "吧"].includes(prev[prev.length - 1] ?? "") && ["吗", "呢", "吧"].includes(last.answer[last.answer.length - 1] ?? "") && prev[prev.length - 1] !== last.answer[last.answer.length - 1];
    const qTitle = qw(v.builder.answer) || v.builder.answer.includes("吗");
    const semantic = neg(last.answer) !== neg(prev) || q(last.answer) !== q(prev) || qw(last.answer) !== qw(prev)
      || particleChanged || (prev.includes("是") !== last.answer.includes("是"));
    if (!semantic && !qTitle) err("7.5", `${id}: финал drill не трансформация`);
    if (idx > 0 && !v.drill.flatMap((d) => d.answer).some((t) => (ownerOf.get(t) ?? idx) < idx)) err("7.5", `${id}: нет interleaving в drill`);
    // Блок 4: ≥1 drill-шаг рециклирует слово/паттерн ПРЕДЫДУЩЕГО урока (slot «повторяем прошлое»).
    if (idx > 0) {
      const prevW = new Set(MICRO[idx - 1].words.map((w) => w[0]));
      if (!v.drill.some((d) => d.answer.some((t) => prevW.has(t))) && !DRILL_RECYCLE_EXEMPT.has(id))
        err("7.5", `${id}: drill не рециклирует прошлый урок ${MICRO[idx - 1].id}`);
    }
  }
  // diversity
  {
    const phrases = [v.builder.answer.join(""), v.drill.length ? v.drill[v.drill.length - 1].answer.join("") : "", v.self.a_zh, v.grammarEx.correct];
    const cnt = new Map<string, number>();
    for (const p of phrases) cnt.set(p, (cnt.get(p) ?? 0) + 1);
    for (const [p, c] of cnt) if (c > 2) err("7.7", `${id}: фраза «${p}» в ${c} заданиях`);
    if (phrases[0] === phrases[1]) err("7.7", `${id}: builder == drill-final`);
    if (phrases[2] === phrases[1]) err("7.7", `${id}: SELF == drill-final`);
    if (cnt.size < 3) err("7.7", `${id}: мало разных фраз: ${[...cnt.keys()].join(" / ")}`);
  }
  // grammarEx / MCQ
  if (v.grammarEx.id !== rule.id) err("7.9", `${id}: grammarEx.id`);
  if (v.grammarEx.wrong.length !== 3 || new Set(v.grammarEx.wrong).size !== 3) err("7.9", `${id}: wrong не 3 уникальных`);
  for (const w of v.grammarEx.wrong) {
    if (w === v.grammarEx.correct) err("7.9", `${id}: wrong==correct`);
    if (!tokenizeZh(w, common)) err("7.9", `${id}: wrong вне горизонта`);
    const dm = w.match(/([\u3400-\u9fff])\1/); if (dm && !DOUBLE_OK.has(dm[0])) err("7.9", `${id}: удвоение в wrong ${w}`);
    const o = titles.get(w); if (o && o !== id) err("7.9", `${id}: wrong совпал с title ${o}`);
  }
  const go = grammarOptions(rule.id);
  if (go.opts.length !== 4 || new Set(go.opts).size !== 4) err("7.9", `${id}: SRS MCQ не 4`);
  if (go.opts[go.correct] !== v.grammarEx.correct) err("7.9", `${id}: MCQ correct index`);
  // si (4.5)
  if (!v.si.stimulus_zh || !v.si.target_form || !v.si.why_ru) err("7.10", `${id}: si пуст (вкл. why_ru)`);
  if (v.si.options_ru.length !== 3 || new Set(v.si.options_ru).size !== 3) err("7.10", `${id}: si options не 3`);
  if (v.si.audio_ref !== keyOf(v.si.stimulus_zh)) err("7.10", `${id}: si.audio_ref`);
  const tf = v.si.target_form.split(/[\/,+()\s]+/).map((x) => x.trim()).filter(Boolean);
  const tfCjk = tf.filter((p) => /[\u3400-\u9fff]/.test(p));
  const hay = v.si.stimulus_zh + m.title_zh + rule.explain + rule.formula;
  if (tfCjk.length && !tfCjk.some((p) => hay.includes(p.replace(/[^\u3400-\u9fff]/g, "")))) err("7.10", `${id}: target_form «${v.si.target_form}» не связан`);
  if (META.test(v.si.stimulus_zh) || v.si.options_ru.some((o) => META.test(o))) err("7.8", `${id}: метаязык si`);
  if (META.test(m.title_ru) || META.test(rule.ru) || META.test(rule.explain) || META.test(rule.formula)) err("7.8", `${id}: метаязык правила`);
  for (const r of FAM_ZH) if (r.test(m.title_zh)) err("7.8", `${id}: blacklist title`);
  // 5.6: пиньинь SI-стимула (все zh↔py через pinyin-pro)
  checkPy(`${id} si`, v.si.stimulus_zh, v.si.stimulus_py);
  // 5.3: event-дуга (v8) — завязка/твист/развязка и «Совет Вики» непустые
  {
    const ev = v.text.event;
    if (!ev?.setup?.trim() || !ev?.twist?.trim() || !ev?.resolution?.trim()) err("5.3", `${id}: event пустой (setup/twist/resolution)`);
    else for (const [k, s] of Object.entries(ev)) if (s.length > 200) err("5.3", `${id}: event.${k} >200 знаков`);
    if (!v.text.tip_ru?.trim()) err("5.3", `${id}: нет tip_ru («Совет Вики»)`);
    else {
      if (v.text.tip_ru.length > 200) err("5.3", `${id}: tip_ru >200 знаков`);
      if (META.test(v.text.tip_ru)) err("7.8", `${id}: метаязык tip_ru`);
    }
  }
  // 5.2: каст — валидные ключи и SELF-партнёр = персонаж каста (ru-имя в role)
  {
    for (const k of v.text.cast ?? []) if (!CAST_BY_KEY[k]) err("5.2", `${id}: каст-ключ «${k}» неизвестен`);
    for (const t of v.self.turns) if (!CAST.some((c) => t.role.includes(c.ru))) err("5.2", `${id}: роль SELF «${t.role}» не персонаж каста`);
  }

  // ===== ОДИН канонический диалог (4.7, 4.2, 4.3, 4.4) =====
  const gc = v.text;
  const lines = gc.dialogue;
  {
    if (!gc.situation?.trim() || gc.situation.length > 200) err("4.2", `${id}: situation пустая/длинная`);
    if (gc.situation.includes("\n\n")) err("4.2", `${id}: situation больше 1–2 строк`);
    if (META.test(gc.situation)) err("7.8", `${id}: метаязык situation`);
    // 4.4: верное число не выводится из situation
    if (gc.situation.includes(gc.stage1.word)) err("4.4", `${id}: stage1-слово в situation (ответ подсвечен)`);
  }
  // 4.2: длина по третям
  {
    const [lo, hi] = stageLines(idx);
    if (lines.length < lo || lines.length > hi) err("4.2", `${id}: реплик ${lines.length}, ждём ${lo}–${hi} (треть ${idx < 17 ? 1 : idx < 34 ? 2 : 3})`);
  }
  const ord = lessonOrder(), pos = ord.indexOf(id);
  const preIds = new Set(ord.slice(0, pos + 1));
  const pre = new Set(MICRO.filter((x) => preIds.has(x.id)).flatMap((x) => x.words.map((w) => w[0])));
  // flow v8: PROPER (имена каста/города) — в i+1-горизонте диалога с первого урока.
  for (const [zh] of PROPER) pre.add(zh);
  const pmax = Math.max(1, ...[...pre].map((w) => w.length));
  const joined = lines.map((l) => l.zh).join("");
  if (!joined.includes(m.title_zh)) err("7.12", `${id}: title не в диалоге`);
  for (const [zh] of m.words) {
    if (!joined.includes(zh)) err("7.4", `${id}: слово ${zh} не в диалоге`);
    if (!gc.anchors.words[zh] || !joined.includes(gc.anchors.words[zh])) err("7.4", `${id}: якорь ${zh}`);
  }
  if (!gc.anchors.rule || !joined.includes(gc.anchors.rule) || !gc.anchors.rule.includes(m.title_zh)) err("7.4", `${id}: якорь правила`);
  const sp = new Set(lines.map((l) => l.speaker));
  if (!sp.has("А") || !sp.has("Б")) err("7.11", `${id}: нет А/Б`);
  // 4.3/4.2: строка за строкой
  let answeredQ = 0, liveReact = 0, newWordAnswer = false;
  lines.forEach((l, i) => {
    const b = badRun(l.zh, pre, pmax);
    if (b) err("4.1", `${id}[${i}]: «${b}» вне горизонта: ${l.zh}`);
    if (!l.zh || !l.ru || !l.py) err("C0", `${id}[${i}]: пусто`);
    checkPy(`${id}[${i}]`, l.zh, l.py);
    const n = (l.zh.match(/[\u3400-\u9fff]/g) || []).length;
    if (n > stageLim(idx)) err("7.14", `${id}[${i}]: ${n}>${stageLim(idx)}: ${l.zh}`);
    avgByStage[idx < 17 ? 0 : idx < 34 ? 1 : 2].push(n);
    for (const r of FAM_ZH) if (r.test(l.zh)) err("7.8", `${id}[${i}]: blacklist ${l.zh}`);
    for (const r of FAM_RU) if (r.test(l.ru)) err("7.8", `${id}[${i}]: blacklist ru ${l.ru}`);
    if (META.test(l.ru) || META.test(l.zh)) err("7.8", `${id}[${i}]: метаязык/угадайка`);
    if (i > 0) {
      const p = lines[i - 1];
      if (p.zh === l.zh) err("4.3", `${id}[${i}]: дубль реплики (echo)`);
      if (p.speaker !== l.speaker && /我也有/.test(l.zh) && /有/.test(p.zh)) err("4.3", `${id}[${i}]: параллелизм «${p.zh}»→«${l.zh}»`);
    }
    if (isReactLine(l.zh, pre, pmax)) liveReact++;
    if (isQ(l.zh) && i < lines.length - 1 && lines[i + 1].speaker !== l.speaker) {
      answeredQ++;
      if (m.words.some(([zh]) => !FUNC_WORDS.has(zh) && lines[i + 1].zh.includes(zh))) newWordAnswer = true;
    }
  });
  if (answeredQ < 1) err("4.2", `${id}: нет вопроса, на который отвечают следующей репликой`);
  if (liveReact < 1) err("4.2", `${id}: нет живой реакции (оценка эвристика)`);
  if (!newWordAnswer) err("4.2", `${id}: нет ответа с новым словом урока (эвристика)`);
  // 4.2: финал = исход (последняя реплика — короткое завершение или с новым словом)
  {
    const last = lines[lines.length - 1];
    const hasNew = m.words.some(([zh]) => zh !== "没有" && last.zh.includes(zh));
    if (!hasNew && last.zh.length > 10 && !/[吧！!。?？]$/s.test(last.zh)) err("4.2", `${id}: финал не похож на исход (эвристика): ${last.zh}`);
  }
  // 4.3: вопросы без ответа (кроме последней реплики)
  lines.forEach((l, i) => {
    if (i === lines.length - 1) return;
    if (!isQ(l.zh)) return;
    if (lines[i + 1].speaker === l.speaker) err("4.3", `${id}[${i}]: вопрос без ответа: ${l.zh}`);
  });
  // 4.3: противоречия спикеров
  {
    const neg = new Map<string, string[]>();
    for (const l of lines) {
      if (l.zh.includes("没有") && l.zh.includes("我有")) err("4.3", `${id}: противоречие в реплике`);
      const list = neg.get(l.speaker) ?? [];
      if (l.zh.includes("没有")) list.push(l.zh.replace(/.*没有/, "").replace(/[，。！？\s].*/, ""));
      if (l.zh.includes("我有")) {
        const obj = l.zh.replace(/.*我有/, "").replace(/[，。！？\s].*/, "");
        if (list.includes(obj)) err("4.3", `${id}: спикер противоречит себе`);
      }
      neg.set(l.speaker, list);
    }
  }
  // 4.4: stage1 — аудио-подсчёт
  {
    const s1 = gc.stage1;
    const lessonWords = new Set(m.words.map(([zh]) => zh));
    if (!lessonWords.has(s1.word)) err("4.4", `${id}: stage1-слово не из урока: ${s1.word}`);
    let c = 0, i = 0;
    while ((i = joined.indexOf(s1.word, i)) >= 0) { c++; i += s1.word.length; }
    if (c < 1) err("4.4", `${id}: stage1-слово не встречается в диалоге`);
    const opts = new Set(s1.options);
    if (s1.options.length !== 3 || opts.size !== 3) err("4.4", `${id}: stage1 options не 3 уникальных`);
    const correct = s1.options[s1.correct_index];
    if (correct !== String(c)) err("4.4", `${id}: stage1 верное «${correct}» != фактическое ${c}`);
    if (!opts.has(String(c))) err("4.4", `${id}: верное число нет в опциях`);
    for (const o of s1.options) if (!/^\d+$/.test(o)) err("4.4", `${id}: stage1 option не число: ${o}`);
    if (s1.correct_index < 0 || s1.correct_index > 2) err("4.4", `${id}: stage1 idx`);
  }
  // gist / detail
  const gq = gc.gist;
  if (!gq || !gq.q_ru?.trim()) err("7.3", `${id}: нет gist`);
  else {
    if (gq.options_ru.length !== 3 || new Set(gq.options_ru).size !== 3) err("7.3", `${id}: gist не 3`);
    if (![0, 1, 2].includes(gq.correct_index)) err("7.3", `${id}: gist idx`);
    if (META.test(gq.q_ru) || gq.options_ru.some((o) => META.test(o))) err("7.8", `${id}: метаязык gist`);
  }
  if (!gc.comprehension.length) err("7.3", `${id}: нет detail`);
  for (const c of gc.comprehension) {
    if (c.options_ru.length !== 3 || new Set(c.options_ru).size !== 3) err("7.3", `${id}: detail не 3`);
    const correct = c.options_ru[c.correct_index];
    if (!lines.some((l) => l.ru === correct || l.ru.includes(correct) || correct.includes(l.ru))) err("7.3", `${id}: detail-ответ не из ru-строк`);
    if (META.test(c.q_ru) || c.options_ru.some((o) => META.test(o))) err("7.8", `${id}: метаязык detail`);
  }
  if (idx > 0) {
    const prevAll = new Set(MICRO.slice(0, idx).flatMap((x) => x.words.map((w) => w[0])));
    if (![...prevAll].some((w) => joined.includes(w))) err("7.14", `${id}: нет рециклинга`);
  }

  // SELF (4.5: ролевая). known БЕЗ PROPER — имена идут через L4 «без штрафа».
  const known = selfKnown(id);
  if (v.self.accepts.length < 3) err("7.13", `${id}: accepts <3`);
  const sItem = { q_ru: "", q_zh: v.self.skeleton, a_zh: v.self.a_zh, a_ru: "", accepts: v.self.accepts };
  for (const a of [v.self.a_zh, ...v.self.accepts]) if (!basicSelfCheck(a, sItem, known).accepted) err("7.13", `${id}: accepts «${a}» не принят`);
  if (negVariant(v.self.a_zh) && !v.self.accepts.some((a) => a.includes("不") || a.includes("没"))) err("7.13", `${id}: accepts без отрицания`);
  {
    const py = (pinyin(v.self.a_zh, { toneType: "none", type: "array", nonZh: "removed" }) as unknown as string[]).join(" ");
    if (!basicSelfCheck(py, sItem, known).accepted) err("7.13", `${id}: пиньинь-ввод «${py}» не принят`);
  }
  if (/(有|是|叫|喜欢|在|要|能|会|想)/.test(rule.zh) && /^[我你他她]/.test(v.self.a_zh)) {
    const ni = v.self.a_zh.slice(0, 1) + rule.zh + "安娜";
    const r = basicSelfCheck(ni, sItem, known);
    if (!r.accepted || r.level !== 4) err("7.13", `${id}: имя «${ni}» не L4 (${r.level})`);
  }
  void checkSelf(v.self.a_zh, sItem, rule, known, { enabled: false }).then((r) => { if (!r.accepted) err("7.13", `${id}: checkSelf эталон`); });
  const [t1, t2] = v.self.turns;
  for (const [ti, t] of [t1, t2].entries()) {
    if (!t.role || !t.prompt_ru || !t.bot_zh || !t.a_zh || !t.skeleton) err("7.13", `${id} ход${ti + 1}: пустые поля`);
    // 5.5: любой ZH-фидбек содержит RU (bot/a/recast/react)
    if (!t.bot_ru?.trim() || !t.a_ru?.trim() || !t.recast_ru?.trim() || !t.react_ru?.trim()) err("5.5", `${id} ход${ti + 1}: ZH-фидбек без RU`);
    if (!t.skeleton.includes("___")) err("7.13", `${id} ход${ti + 1}: скелет без ___`);
    if (t.skeleton.includes(t.a_zh) || t.prompt_ru.includes(t.a_zh) || t.role.includes(t.a_zh) || t.bot_zh.includes(t.a_zh)) err("7.13", `${id} ход${ti + 1}: канонический ответ в вопросе`);
    if (!t.recast_zh.includes(t.a_zh)) err("7.13", `${id} ход${ti + 1}: recast без ответа`);
    const kb = badRun(t.bot_zh, common, cmax); if (kb) err("7.13", `${id} ход${ti + 1}: реплика бота вне горизонта ${kb}`);
    if (!basicSelfCheck(t.a_zh, { q_ru: t.prompt_ru, q_zh: t.skeleton, a_zh: t.a_zh, a_ru: t.a_ru, accepts: t.accepts }, known).accepted) err("7.13", `${id} ход${ti + 1}: эталон хода не принят`);
    // 3.3: реакция — не «спасибо» на утверждение
    if (!/[?？吗呢吧]/.test(t.a_zh) && /谢谢/.test(t.react_zh) && !/很好|哦|真巧/.test(t.react_zh)) err("4.5", `${id} ход${ti + 1}: реакция «спасибо» на утверждение`);
  }
  if (t1.a_zh === t2.a_zh) err("7.13", `${id}: ходы одинаковы`);
  // 3.3: ход 2 — отрицание/вопрос (polarity)
  if (!/(不|没|别|吗|呢|？|\?)/.test(t2.a_zh) && t2.prompt_ru !== t1.prompt_ru && !/вопрос|отриц/i.test(t2.prompt_ru)) err("4.5", `${id}: ход 2 не отрицание и не вопрос (эвристика)`);
  // компоненты
  for (const w of v.words) {
    if (!w.components.length) err("7.15", `${id}: нет компонентов у ${w.zh}`);
    for (const c of w.components) if (c.real !== hasComponents(c.ch)) err("7.15", `${id}: флаг ${c.ch}`);
  }
  for (const [zh, py] of m.words) checkPy(`${id} слово`, zh, py);
});

// 5.1: покрытие плана v8 — order ⊇ все grammar-micro, modes ∈ {full, fast} на каждый.
// fast-fail → full (mode=full + completed снят) — юнит-тесты `npm run test` (Блок 3).
{
  const ids = MICRO.map((m) => m.id);
  const ord = lessonOrder();
  if (ord.length !== ids.length || new Set(ord).size !== ord.length) err("5.1", `lessonOrder: ${ord.length} (ждём ${ids.length} уникальных)`);
  for (const id of ids) if (!ord.includes(id)) err("5.1", `${id} нет в lessonOrder`);
  const plan = newCanonicalPlan("travel", new Set(["L01a"]));
  if (plan.version !== 8) err("5.1", `plan.version ${plan.version} != 8`);
  if (JSON.stringify(plan.order) !== JSON.stringify(ord)) err("5.1", "plan.order != канонический порядок (не все микро)");
  if (Object.keys(plan.modes).length !== ids.length) err("5.1", `modes заданы на ${Object.keys(plan.modes).length}/${ids.length} микро`);
  for (const [id, mode] of Object.entries(plan.modes)) if (mode !== "full" && mode !== "fast") err("5.1", `${id}: mode «${mode}» (не full/fast)`);
  if (plan.plan?.some((x) => x.micro_id === "L01a")) err("5.1", "plan содержит completed-урок");
  if ((plan.plan?.length ?? 0) !== ids.length - 1) err("5.1", `plan.length ${plan.plan?.length} (ждём ${ids.length - 1})`);
  const fastPlan = newCanonicalPlan("work", new Set(), undefined, ["L03a", "L05c"]);
  if (fastPlan.modes.L03a !== "fast" || fastPlan.modes.L05c !== "fast" || fastPlan.modes.L02a !== "full") err("5.1", "fastMicros не применяет modes");
  const mig = migratePlanToV8({ order: ids.slice(0, 40), skips: ["L99x"], pacing: { lessons_per_day: 2, review_density: "high" } }, "study");
  if (mig.version !== 8 || JSON.stringify(mig.order) !== JSON.stringify(ord)) err("5.1", "migratePlanToV8: order не полный канонический");
  for (const [id, mode] of Object.entries(mig.modes)) if (mode !== "full") err("5.1", `migrate ${id}: mode ${mode} (в миграции — full)`);
  if (mig.skips.length !== 0) err("5.1", "migratePlanToV8: неизвестные skips не отброшены");
}

// 5.2: каст — инвариантность карточек, продолжительность, местоимения, ≥60% диалогов.
{
  if (CAST.length !== 5) err("5.2", `каст ${CAST.length} (ждём 5)`);
  const keys = new Set<string>();
  const properNames = new Set(PROPER.map(([zh]) => zh));
  const wordsOf = (s: string) => s.split(/[^а-яА-ЯёЁ]+/).filter(Boolean);
  const M_W = ["студент", "одногруппник", "ученик", "официант", "брат", "сын"];
  const F_W = ["студентка", "одногруппница", "ученица", "официантка", "подруга", "сестра", "дочь"];
  for (const c of CAST) {
    if (keys.has(c.key)) err("5.2", `каст-ключ дубль ${c.key}`);
    keys.add(c.key);
    if (c.name.length < 2 || !c.pinyin.trim() || !c.ru.trim() || !c.nationality.trim() || !c.occupation.trim()) err("5.2", `${c.key}: пустое поле карточки`);
    if (c.gender !== "m" && c.gender !== "f") err("5.2", `${c.key}: gender «${c.gender}»`);
    if (c.age < 16 || c.age > 80) err("5.2", `${c.key}: возраст ${c.age}`);
    if (c.facts.length < 2) err("5.2", `${c.key}: фактов ${c.facts.length} (<2)`);
    if (!properNames.has(c.name)) err("5.2", `${c.key}: имя «${c.name}» не в PROPER`);
    checkPy(`каст ${c.key}`, c.name, c.pinyin);
    // местоимения/род: род relation-слова в карточке совпадает с полом персонажа
    const txt = `${c.occupation} ${c.relations.join(" ")} ${c.facts.join(" ")}`;
    const wd = wordsOf(txt);
    const flagged = c.gender === "f" ? M_W : F_W;
    for (const w of flagged) if (wd.includes(w)) err("5.2", `${c.key}: «${w}» — ${c.gender === "f" ? "мужской" : "женский"} род при персонаже-${c.gender === "f" ? "женщине" : "мужчине"}`);
  }
  const use = new Map<string, number>();
  let withCast = 0;
  for (const m of MICRO) {
    const cs = lessonV5(m.id).text.cast ?? [];
    if (cs.length === 2) withCast++;
    for (const k of cs) use.set(k, (use.get(k) ?? 0) + 1);
  }
  console.log(`cast: ${withCast}/${MICRO.length} диалогов с кастом (${Math.round(100 * withCast / MICRO.length)}%)`);
  if (withCast / MICRO.length < 0.6) err("5.2", `каст в ${Math.round(100 * withCast / MICRO.length)}% диалогов (<60%)`);
  for (const c of CAST) {
    const n = use.get(c.key) ?? 0;
    if (n < 2) err("5.2", `${c.key} (${c.name}): ${n} диалог(а) — персонаж не рекуррентный (продолжительность)`);
  }
}

// 5.6: глоссарий — 1 слово = 1 перевод (7.14 выше) + POS (POS_MAP на все слова).
{
  const uniq = new Set(MICRO.flatMap((m) => m.words.map((w) => w[0])));
  const miss = [...uniq].filter((zh) => !POS_MAP[zh]);
  if (miss.length) err("5.6", `без POS: ${miss.join(", ")}`);
  console.log(`POS: ${uniq.size - miss.length}/${uniq.size}`);
}

// компоненты ≥80%
{
  const real = [...newChars].filter((ch) => hasComponents(ch)).length;
  const ratio = newChars.size ? real / newChars.size : 1;
  console.log(`components: ${real}/${newChars.size} = ${(100 * ratio).toFixed(1)}%`);
  if (ratio < 0.8) err("7.15", `компоненты у ${(100 * ratio).toFixed(1)}% (<80%)`);
}
// сложность
{
  const avg = avgByStage.map((a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0));
  console.log(`avg line length: ${avg.map((x) => x.toFixed(2)).join(" → ")}`);
  if (!(avg[0] <= avg[1] + 0.4 && avg[1] <= avg[2] + 0.7)) err("7.14", `нет нарастания: ${avg.map((x) => x.toFixed(1)).join(" → ")}`);
}
// копирайт
{
  for (const k of ["praise", "wrong"]) {
    const p = POOLS[k] ?? [];
    if (p.length < 8) err("7.19", `POOLS.${k} <8`);
    for (const t of p) if (!t.includes("{full}") || !t.includes("{why}")) err("7.19", `${k}: нет {full}/{why}: ${t}`);
    for (const t of p) if (/👌\s*Идёт/i.test(t)) err("7.19", `generic похвала: ${t}`);
  }
  const sum = POOLS.summary ?? [];
  if (sum.length < 5) err("7.19", `POOLS.summary <5`);
  for (const t of sum) if (!/завтра|через день/i.test(t)) err("7.19", `SUMMARY без завтра: ${t.slice(0, 50)}`);
  for (const k of ["warmup", "summary"]) if ((POOLS[k] ?? []).length < 5) err("7.12", `POOLS.${k} <5`);
  for (const [k, pool] of Object.entries(POOLS)) {
    if (!pool.length) err("C0", `POOLS.${k} пуст`);
    for (const s of pool) if (META.test(s)) err("7.8", `POOLS.${k}: метаязык/угадайка`);
  }
}
// placement_bank
{
  if (PLACEMENT_BANK.length < 40) err("7.18", `bank ${PLACEMENT_BANK.length} (<40)`);
  const ids = new Set<string>(), types = new Set<string>();
  const gIds = new Set(MICRO.flatMap((m) => m.grammar.map((g) => g.id)));
  for (const it of PLACEMENT_BANK) {
    if (ids.has(it.id)) err("7.18", `bank дубль ${it.id}`);
    ids.add(it.id); types.add(it.type);
    if (!validateBankItem(it)) err("7.18", `bank невалидно ${it.id}`);
    if (new Set(it.options).size !== it.options.length) err("7.18", `${it.id}: options дубль`);
    for (const w of it.refs.words ?? []) if (!WORD_INDEX["w" + w]) err("7.18", `${it.id}: word ${w}`);
    for (const g of it.refs.grammar ?? []) if (!gIds.has(g)) err("7.18", `${it.id}: grammar ${g}`);
    if (!MICRO.find((m) => m.id === it.micro)) err("7.18", `${it.id}: micro ${it.micro}`);
    if (META.test(it.stimulus_zh + it.question_ru + it.options.join(" "))) err("7.8", `${it.id}: метаязык`);
    for (const r of FAM_ZH) if (r.test(it.stimulus_zh)) err("7.8", `${it.id}: blacklist`);
    // 5.8: ответ выводим (explanation объясняет верный вариант), options 4/непустые
    if (!it.explanation_ru.trim()) err("5.8", `${it.id}: нет explanation (ответ не выводим)`);
    if (it.options.length !== 4 || it.options.some((o) => !o.trim())) err("5.8", `${it.id}: options (ждём 4 непустых)`);
  }
  // 5.8: уровень последователен (1 → 2 → 3)
  let prevLvl = 0;
  for (const it of PLACEMENT_BANK) {
    if (it.level < prevLvl) err("5.8", `${it.id}: level ${it.level} после ${prevLvl}`);
    prevLvl = it.level;
  }
  for (const t of ["dialogue", "gap", "reply"]) if (!types.has(t)) err("7.18", `bank нет типа ${t}`);
  console.log(`placement_bank: ${PLACEMENT_BANK.length}`);
}
// 4.6: bonus packs
{
  const curWords = new Set(MICRO.flatMap((m) => m.words.map((w) => w[0])));
  const seen = new Map<string, string>();
  for (const p of GOAL_PACKS) for (const [zh] of p.words) {
    if (curWords.has(zh)) err("4.6", `pack ${p.goal}/${p.parent}: ${zh} в curriculum`);
    if (seen.has(zh) && seen.get(zh) !== `${p.goal}/${p.parent}`) err("4.6", `pack дубль слова ${zh}`);
    seen.set(zh, `${p.goal}/${p.parent}`);
  }
  for (const w of PACK_WORDS) checkPy(`pack ${w.goal}/${w.parent}`, w.zh, w.py);
  console.log(`goal_packs: ${GOAL_PACKS.length} пакетов, ${PACK_WORDS.length} слов`);
}
// 5.6: покрытие официального HSK 3.0 L1 (506 форм): курс ∪ PROPER ∪ токенизация ∪ DEFERRED.
{
  const vocab = new Set(ALL_ZH.map((w) => w.zh));
  let covered = 0;
  for (const f of HSK30_L1_FORMS) {
    const ok = vocab.has(f) || hskTokenizable(f, vocab) || HSK30_L1_DEFERRED[f] != null;
    if (ok) covered++;
    else err("5.6", `HSK30 L1 «${f}» не покрыт: нет в курсе, не токенизуется, нет DEFERRED-причины`);
  }
  for (const f of Object.keys(HSK30_L1_DEFERRED)) {
    if (vocab.has(f) || hskTokenizable(f, vocab)) err("5.6", `DEFERRED «${f}» уже покрывается курсом`);
  }
  console.log(`hsk30_l1: ${covered}/${HSK30_L1_FORMS.length} форм покрыто, deferred=${Object.keys(HSK30_L1_DEFERRED).length}`);
}
// аудио
{
  const manPath = join(AUDIO_DIR, "manifest.json");
  if (!existsSync(manPath)) err("7.17", "нет manifest.json");
  else {
    const man = JSON.parse(readFileSync(manPath, "utf8")) as { version: number; engine?: string; files: Record<string, { text: string; voice: string; engine?: string; sha1: string; duration_ms: number; kind: string }> };
    if ((man.version ?? 0) < 3 || !man.engine) err("7.17", "манифест не v3/engine");
    const exp = new Map<string, { text: string; kind: string; lines?: { text: string; voice: string }[]; lesson?: string }>();
    for (const m of MICRO) {
      exp.set(keyOf(m.title_zh), { text: m.title_zh, kind: "title" });
      for (const [zh] of m.words) exp.set(keyOf(zh), { text: zh, kind: "word" });
      const v = lessonV5(m.id);
      exp.set(v.si.audio_ref, { text: v.si.stimulus_zh, kind: "si" });
      const lines = v.text.dialogue.map((l) => ({ text: l.zh, voice: (l.speaker === "Б" ? "B" : "A") as "A" | "B" }));
      for (const l of lines) exp.set(keyOfVoice(l.text, l.voice), { text: l.text, kind: "line", lesson: m.id });
      exp.set(keyOfDialogue(m.id), { text: lines.map((l) => l.text).join(" / "), kind: "dialogue", lines, lesson: m.id });
    }
    for (const w of PACK_WORDS) exp.set(keyOf(w.zh), { text: w.zh, kind: "pack" });
    const TONES = ["妈", "麻", "马", "骂"];
    for (const t of TONES) exp.set(keyOf(t), { text: t, kind: "tone" });
    const syll = (t: string) => (pinyin(t, { toneType: "none", type: "array", nonZh: "removed" }) as unknown as string[]).filter((s) => /^[a-zü]+$/i.test(s)).length;
    const sha = (f: string) => createHash("sha1").update(readFileSync(f)).digest("hex");
    for (const [key, e] of exp) {
      const p = join(AUDIO_DIR, key + ".mp3");
      if (!existsSync(p) || statSync(p).size <= 512) { err("7.17", `нет/битое аудио ${e.kind} ${key}`); continue; }
      const me = man.files[key];
      if (!me) { err("7.17", `манифест неполон ${key}`); continue; }
      if (me.text !== e.text) err("7.17", `text mismatch ${key}`);
      if (me.sha1 !== sha(p)) err("7.17", `sha1 mismatch ${key}`);
      if (!me.engine) err("7.17", `engine missing ${key}`);
      const dur = me.duration_ms;
      if (e.kind === "dialogue" && e.lines) {
        const tot = e.lines.reduce((s, l) => s + syll(l.text), 0);
        const min = Math.max(0.8, tot * 0.30) * 1000, max = (tot * 1.2 + e.lines.length * 0.5 + 1) * 1000;
        if (dur < min || dur > max) err("7.17", `диалог ${e.lesson} ${dur} вне [${Math.round(min)},${Math.round(max)}]`);
        const engines = new Set<string>();
        for (const l of e.lines) {
          const k = keyOfVoice(l.text, (l.voice === "B" ? "B" : "A") as "A" | "B");
          const le = man.files[k];
          if (!le) err("7.17", `диалог ${e.lesson}: нет реплики ${l.voice}`);
          else engines.add(le.engine ?? "?");
        }
        if (engines.size < 2) err("7.17", `диалог ${e.lesson}: голоса не различимы (${[...engines].join(",")})`);
      } else {
        const sy = Math.max(1, syll(e.text));
        // 5.7: duration min = max(0.8с, слогов×0.30с) (tts.ts гарантирует паддингом)
        const min = Math.max(0.8, sy * 0.30) * 1000;
        if (dur < min) err("5.7", `${e.kind} ${e.text.slice(0, 20)}: ${dur} < ${Math.round(min)}`);
      }
    }
    // 5.7: «Совет Вики» (tip_ru) НЕ озвучивается — в манифесте не встречается
    for (const m of MICRO) {
      const tip = lessonV5(m.id).text.tip_ru;
      if (tip?.trim() && Object.values(man.files).some((f) => f.text === tip)) err("5.7", `${m.id}: tip_ru озвучен (в манифесте)`);
    }
    // сироты: файлы без ожидания (5.7: строго 0)
    const expected = new Set([...exp.keys()]);
    let orphans = 0;
    for (const f of readdirSync(AUDIO_DIR)) {
      if (!f.endsWith(".mp3")) continue;
      const k = f.slice(0, -4);
      if (!expected.has(k)) { orphans++; err("5.7", `сирота ${f}`); }
    }
    console.log(`аудио: ${Object.keys(man.files).length} файлов, сирот ${orphans}`);
  }
}

if (errors.length) {
  console.error(`VALIDATE: ${errors.length} ошибок`);
  for (const e of errors) console.error("  " + e);
  process.exit(1);
}
console.log(`VALIDATE OK: уроков ${MICRO.length}, слов ${totalWords}`);
