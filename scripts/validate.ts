// scripts/validate.ts — проверки контента v5+v6 (npm run validate): 7.1–7.19.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { pinyin } from "pinyin-pro";
import { MICRO, WORD_INDEX, allowedUpTo } from "../src/data/bot/curriculum.js";
import { GOALS, TONE_ZH } from "../src/data/bot/lessons_content.js";
import { POOLS } from "../src/data/bot/copy.js";
import { lessonV5, commonAllowed, tokenizeZh, slotDiff, negVariant } from "../src/content.js";
import { lessonOrder } from "../src/order.js";
import { grammarOptions, wordTasks, isFunctionalWord } from "../src/options.js";
import { basicSelfCheck, checkSelf } from "../src/selfcheck.js";
import { hasComponents } from "../src/data/bot/components.js";
import { PLACEMENT_BANK } from "../src/data/bot/placement_bank.js";
import { validateBankItem } from "../src/onboarding.js";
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
const TONE_MAP: Record<string, string> = { ā: "a", á: "a", ǎ: "a", à: "a", ē: "e", é: "e", ě: "e", è: "e", ī: "i", í: "i", ǐ: "i", ì: "i", ō: "o", ó: "o", ǒ: "o", ò: "o", ū: "u", ú: "u", ǔ: "u", ù: "u", ǖ: "ü", ǘ: "ü", ǚ: "ü", ǜ: "ü" };
const skel = (s: string) => s.toLowerCase().split("").map((c) => TONE_MAP[c] ?? c).join("");
const tchar = (s: string) => { const l = [...s].at(-1) ?? ""; return l && TONE_MAP[l] ? l : null; };
const PY_ALT: Record<string, string[]> = { "谁": ["shéi", "shuí"], "儿": ["r", "er", "ér"], "了": ["le", "liǎo"] };
function checkPy(ctx: string, zh: string, py: string): void {
  const lib = (pinyin(zh, { toneType: "symbol", type: "array", nonZh: "removed" }) as unknown as string[]).filter((s) => /^[a-z\u00c0-\u024f]+$/.test(s)).map((s) => s.toLowerCase());
  if (!lib.length) return;
  const g = py.toLowerCase().replace(/[^a-z\u00c0-\u024f]+/g, "");
  const chars = CJK(zh).join("");
  if (chars.length !== lib.length) { if (skel(g) !== skel(lib.join(""))) err("7.14", `${ctx}: пиньинь "${zh}": дано «${py}», ждём «${lib.join(" ")}»`); return; }
  let pos = 0;
  for (let i = 0; i < lib.length; i++) {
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
    if (!a || !b || a === b || chars[i] === "一" || chars[i] === "不") continue;
    err("7.14", `${ctx}: тон "${zh}" (${chars[i]}): дано «${gt}», ждём «${L}»`);
  }
}
const sameMs = (a: string[], b: string[]) => [...a].sort().join("|") === [...b].sort().join("|");
const DOUBLE_OK = new Set(["妈妈", "爸爸", "谢谢", "哥哥", "弟弟", "姐姐", "妹妹"]);
const stageLim = (i: number) => (i < 16 ? 7 : i < 32 ? 10 : 14);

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
const avgByStage: number[][] = [[], [], []];
const newChars = new Set<string>(), seenChars = new Set<string>();
let totalWords = 0;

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
  const ctext = (ctx: string, t: string) => { const b = badRun(t, common, cmax); if (b) err("7.1", `${id}: ${ctx} — «${b}» вне горизонта: "${t.slice(0, 50)}"`); };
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
  // noticing / words / budget
  if (v.noticing.options_ru.length !== 3 || new Set(v.noticing.options_ru).size !== 3) err("7.7", `${id}: noticing не 3`);
  if (META.test(v.noticing.q_ru) || v.noticing.options_ru.some((o) => META.test(o))) err("7.8", `${id}: метаязык noticing`);
  const wt = wordTasks(id, m);
  if (wt.length > 2 || wt.length < 1) err("7.7", `${id}: wordTasks ${wt.length}`);
  for (const t of wt) {
    if (isFunctionalWord(t.word) || t.word[0] === "没有") err("7.7", `${id}: матчинг частицы/没有`);
    if (t.options.length !== 4 || new Set(t.options).size !== 4) err("7.9", `${id}: word options не 4`);
  }
  const compMax = Math.max(...GOALS.map((g) => v.goals[g].comprehension.length));
  if (compMax > 2) err("7.7", `${id}: comprehension >2`);
  const budget = 1 + 1 + compMax + wt.length + 1 + 1 + 1 + v.drill.length + 2;
  if (budget > 12) err("7.7", `${id}: бюджет ${budget} (>12)`);
  if (v.drill.length < 2 || v.drill.length > 3) err("7.5", `${id}: drill шагов ${v.drill.length}`);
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
  // si
  if (!v.si.stimulus_zh || !v.si.target_form) err("7.10", `${id}: si пуст`);
  if (v.si.options_ru.length !== 3 || new Set(v.si.options_ru).size !== 3) err("7.10", `${id}: si options не 3`);
  if (v.si.audio_ref !== keyOf(v.si.stimulus_zh)) err("7.10", `${id}: si.audio_ref`);
  const tf = v.si.target_form.split(/[\/,+()\s]+/).map((x) => x.trim()).filter(Boolean);
  const tfCjk = tf.filter((p) => /[\u3400-\u9fff]/.test(p));
  const hay = v.si.stimulus_zh + m.title_zh + rule.explain + rule.formula;
  if (tfCjk.length && !tfCjk.some((p) => hay.includes(p.replace(/[^\u3400-\u9fff]/g, "")))) err("7.10", `${id}: target_form «${v.si.target_form}» не связан`);
  if (META.test(v.si.stimulus_zh) || v.si.options_ru.some((o) => META.test(o))) err("7.8", `${id}: метаязык si`);
  if (META.test(m.title_ru) || META.test(rule.ru) || META.test(rule.explain) || META.test(rule.formula)) err("7.8", `${id}: метаязык правила`);
  for (const r of FAM_ZH) if (r.test(m.title_zh)) err("7.8", `${id}: blacklist title`);

  // цели
  const sigs = new Set<string>(), sits = new Set<string>();
  for (const g of GOALS) {
    const gc = v.goals[g], lines = gc.dialogue;
    if (lines.length < 4 || lines.length > 8) err("7.11", `${id}/${g}: реплик ${lines.length}`);
    const sig = lines.map((l) => `${l.speaker}:${l.zh}`).join("|");
    if (sigs.has(sig)) err("7.11", `${id}/${g}: диалог-клон`); sigs.add(sig);
    if (sits.has(gc.situation)) err("7.11", `${id}/${g}: situation дубль`); sits.add(gc.situation);
    const pref = g === "travel" ? "Ты в поездке." : g === "work" ? "Ты на работе." : g === "study" ? "Ты на учёбе." : "Ты говоришь о себе.";
    if (!gc.situation.startsWith(pref)) err("7.11", `${id}/${g}: situation не по цели`);
    if (META.test(gc.situation)) err("7.8", `${id}/${g}: метаязык situation`);
    const ord = lessonOrder(g), pos = ord.indexOf(id);
    const preIds = new Set(ord.slice(0, pos + 1));
    const pre = new Set(MICRO.filter((x) => preIds.has(x.id)).flatMap((x) => x.words.map((w) => w[0])));
    const pmax = Math.max(1, ...[...pre].map((w) => w.length));
    const joined = lines.map((l) => l.zh).join("");
    if (!joined.includes(m.title_zh)) err("7.12", `${id}/${g}: title не в диалоге`);
    for (const [zh] of m.words) {
      if (!joined.includes(zh)) err("7.4", `${id}/${g}: слово ${zh} не в диалоге`);
      if (!gc.anchors.words[zh] || !joined.includes(gc.anchors.words[zh])) err("7.4", `${id}/${g}: якорь ${zh}`);
    }
    if (!gc.anchors.rule || !joined.includes(gc.anchors.rule) || !gc.anchors.rule.includes(m.title_zh)) err("7.4", `${id}/${g}: якорь правила`);
    const sp = new Set(lines.map((l) => l.speaker));
    if (!sp.has("А") || !sp.has("Б")) err("7.11", `${id}/${g}: нет А/Б`);
    lines.forEach((l, i) => {
      const b = badRun(l.zh, pre, pmax);
      if (b) err("7.1", `${id}/${g}[${i}]: «${b}» вне горизонта: ${l.zh}`);
      if (!l.zh || !l.ru || !l.py) err("C0", `${id}/${g}[${i}]: пусто`);
      checkPy(`${id} ${g}[${i}]`, l.zh, l.py);
      const n = (l.zh.match(/[\u3400-\u9fff]/g) || []).length;
      if (n > stageLim(idx)) err("7.14", `${id}/${g}[${i}]: ${n}>${stageLim(idx)}: ${l.zh}`);
      avgByStage[idx < 16 ? 0 : idx < 32 ? 1 : 2].push(n);
      for (const r of FAM_ZH) if (r.test(l.zh)) err("7.8", `${id}/${g}[${i}]: blacklist ${l.zh}`);
      for (const r of FAM_RU) if (r.test(l.ru)) err("7.8", `${id}/${g}[${i}]: blacklist ru ${l.ru}`);
      if (META.test(l.ru) || META.test(l.zh)) err("7.8", `${id}/${g}[${i}]: метаязык/угадайка`);
      if (i > 0) {
        const p = lines[i - 1];
        if (p.zh === l.zh) err("7.11", `${id}/${g}[${i}]: дубль реплики`);
        if (p.speaker !== l.speaker && /我也有/.test(l.zh) && /有/.test(p.zh)) err("7.11", `${id}/${g}[${i}]: параллелизм «${p.zh}»→«${l.zh}»`);
      }
    });
    // противоречия
    const neg = new Map<string, string[]>();
    for (const l of lines) {
      if (l.zh.includes("没有") && l.zh.includes("我有")) err("7.11", `${id}/${g}: противоречие в реплике`);
      const list = neg.get(l.speaker) ?? [];
      if (l.zh.includes("没有")) list.push(l.zh.replace(/.*没有/, "").replace(/[，。！？\s].*/, ""));
      if (l.zh.includes("我有")) {
        const obj = l.zh.replace(/.*我有/, "").replace(/[，。！？\s].*/, "");
        if (list.includes(obj)) err("7.11", `${id}/${g}: спикер противоречит себе`);
      }
      neg.set(l.speaker, list);
    }
    const gq = gc.gist;
    if (!gq || !gq.q_ru?.trim()) err("7.3", `${id}/${g}: нет gist`);
    else {
      if (gq.options_ru.length !== 3 || new Set(gq.options_ru).size !== 3) err("7.3", `${id}/${g}: gist не 3`);
      if (![0, 1, 2].includes(gq.correct_index)) err("7.3", `${id}/${g}: gist idx`);
      if (META.test(gq.q_ru) || gq.options_ru.some((o) => META.test(o))) err("7.8", `${id}/${g}: метаязык gist`);
    }
    if (!gc.comprehension.length) err("7.3", `${id}/${g}: нет detail`);
    for (const c of gc.comprehension) {
      if (c.options_ru.length !== 3 || new Set(c.options_ru).size !== 3) err("7.3", `${id}/${g}: detail не 3`);
      const correct = c.options_ru[c.correct_index];
      if (!lines.some((l) => l.ru === correct || l.ru.includes(correct) || correct.includes(l.ru))) err("7.3", `${id}/${g}: detail-ответ не из ru-строк`);
      if (META.test(c.q_ru) || c.options_ru.some((o) => META.test(o))) err("7.8", `${id}/${g}: метаязык detail`);
    }
    if (idx > 0) {
      const prevAll = new Set(MICRO.slice(0, idx).flatMap((x) => x.words.map((w) => w[0])));
      if (![...prevAll].some((w) => joined.includes(w))) err("7.14", `${id}/${g}: нет рециклинга`);
    }
  }

  // SELF
  const known = new Set(allowedUpTo(id).words.map((w) => w.zh));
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
  checkSelf(v.self.a_zh, sItem, rule, known, { enabled: false }).then((r) => { if (!r.accepted) err("7.13", `${id}: checkSelf эталон`); });
  for (const g of GOALS) {
    const turns = v.self.turns[g];
    if (!turns || turns.length !== 2) { err("7.13", `${id}/${g}: ролевая не 2 хода`); continue; }
    turns.forEach((t, ti) => {
      if (!t.role || !t.prompt_ru || !t.bot_zh || !t.a_zh || !t.skeleton) err("7.13", `${id}/${g} ход${ti + 1}: пустые поля`);
      if (!t.skeleton.includes("___")) err("7.13", `${id}/${g} ход${ti + 1}: скелет без ___`);
      if (t.skeleton.includes(t.a_zh) || t.prompt_ru.includes(t.a_zh) || t.role.includes(t.a_zh) || t.bot_zh.includes(t.a_zh)) err("7.13", `${id}/${g} ход${ti + 1}: канонический ответ в вопросе`);
      if (!t.recast_zh.includes(t.a_zh)) err("7.13", `${id}/${g} ход${ti + 1}: recast без ответа`);
      const kb = badRun(t.bot_zh, common, cmax); if (kb) err("7.13", `${id}/${g} ход${ti + 1}: реплика бота вне горизонта ${kb}`);
      if (!basicSelfCheck(t.a_zh, { q_ru: t.prompt_ru, q_zh: t.skeleton, a_zh: t.a_zh, a_ru: t.a_ru, accepts: t.accepts }, known).accepted) err("7.13", `${id}/${g} ход${ti + 1}: эталон хода не принят`);
    });
    if (turns[0].a_zh === turns[1].a_zh) err("7.13", `${id}/${g}: ходы одинаковы`);
  }
  // компоненты
  for (const w of v.words) {
    if (!w.components.length) err("7.15", `${id}: нет компонентов у ${w.zh}`);
    for (const c of w.components) if (c.real !== hasComponents(c.ch)) err("7.15", `${id}: флаг ${c.ch}`);
  }
  for (const [zh, py] of m.words) checkPy(`${id} слово`, zh, py);
});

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
  }
  for (const t of ["dialogue", "gap", "reply"]) if (!types.has(t)) err("7.18", `bank нет типа ${t}`);
  console.log(`placement_bank: ${PLACEMENT_BANK.length}`);
}
// аудио
{
  const manPath = join(AUDIO_DIR, "manifest.json");
  if (!existsSync(manPath)) err("7.17", "нет manifest.json");
  else {
    const man = JSON.parse(readFileSync(manPath, "utf8")) as { version: number; engine?: string; files: Record<string, { text: string; voice: string; engine?: string; sha1: string; duration_ms: number; kind: string }> };
    if ((man.version ?? 0) < 3 || !man.engine) err("7.17", "манифест не v3/engine");
    const exp = new Map<string, { text: string; kind: string; lines?: { text: string; voice: string }[]; lesson?: string; goal?: string }>();
    for (const m of MICRO) {
      exp.set(keyOf(m.title_zh), { text: m.title_zh, kind: "title" });
      for (const [zh] of m.words) exp.set(keyOf(zh), { text: zh, kind: "word" });
      const v = lessonV5(m.id);
      exp.set(v.si.audio_ref, { text: v.si.stimulus_zh, kind: "si" });
      for (const g of GOALS) {
        const gc = v.goals[g];
        for (const l of gc.dialogue) exp.set(keyOfVoice(l.zh, l.speaker === "Б" ? "B" : "A"), { text: l.zh, kind: "line", lesson: m.id, goal: g });
        exp.set(keyOfDialogue(m.id, g), { text: gc.dialogue.map((l) => l.zh).join(" / "), kind: "dialogue", lines: gc.dialogue.map((l) => ({ text: l.zh, voice: l.speaker === "Б" ? "B" : "A" })), lesson: m.id, goal: g });
      }
    }
    for (const t of TONE_ZH) exp.set(keyOf(t), { text: t, kind: "tone" });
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
        if (dur < min || dur > max) err("7.17", `диалог ${e.lesson}/${e.goal} ${dur} вне [${Math.round(min)},${Math.round(max)}]`);
        const engines = new Set<string>();
        for (const l of e.lines) {
          const k = keyOfVoice(l.text, l.voice === "B" ? "B" : "A");
          const le = man.files[k];
          if (!le) err("7.17", `диалог ${e.lesson}/${e.goal}: нет реплики ${l.voice}`);
          else engines.add(le.engine ?? "?");
        }
        if (engines.size < 2) err("7.17", `диалог ${e.lesson}/${e.goal}: голоса не различимы (${[...engines].join(",")})`);
      } else {
        const sy = Math.max(1, syll(e.text));
        const min = Math.max(0.8, sy * 0.30) * 1000, max = (sy * 1.2 + 1) * 1000;
        if (dur < min || dur > max) err("7.17", `${e.kind} "${e.text}" ${dur} вне [${Math.round(min)},${Math.round(max)}]`);
      }
    }
    for (const f of readdirSync(AUDIO_DIR)) if (f.endsWith(".mp3") && !exp.has(f.slice(0, -4))) err("7.17", `сирота ${f}`);
    for (const k of Object.keys(man.files)) if (!exp.has(k)) err("7.17", `лишняя запись манифеста ${k}`);
    console.log(`audio expected: ${exp.size}`);
  }
}
// FSM/события
{
  const bot = readFileSync("src/bot.ts", "utf8"), ai = readFileSync("src/ai.ts", "utf8"), onb = readFileSync("src/onboarding.ts", "utf8"), db = readFileSync("src/db.ts", "utf8");
  const used = new Set<string>();
  for (const m of bot.matchAll(/V\(ctx,\s*"([a-z_]+)"/g)) used.add(m[1]);
  for (const m of bot.matchAll(/V\(ctx,\s*[^,]+?\?\s*"([a-z_]+)"\s*:\s*"([a-z_]+)"/g)) { used.add(m[1]); used.add(m[2]); }
  for (const m of bot.matchAll(/vika\("([a-z_]+)"/g)) used.add(m[1]);
  for (const k of used) if (!POOLS[k]) err("C0", `bot использует отсутствующий POOLS.${k}`);
  for (const kw of ["ONBOARD_FREE", "ADAPTIVE_TEST", "REMEDIAL", "ZERO_SOFT", "q:TXT:listen", "q:TXT:esc", "q:TXT:detail", "au:dlg", "a:TG:", "a:TD:", "a:NT:", "a:SI:", "co:", "recast", "state_version", "bot.catch", "remedial_inserted"]) {
    if (!bot.includes(kw)) err("7.16", `bot.ts нет ${kw}`);
  }
  if (/Promise\.all/.test(bot)) err("C0", "Promise.all в bot.ts");
  if (/V\(ctx,\s*"q_grammar",\s*\{\s*g:/.test(bot)) err("7.8", "формула в warmup-вопросе");
  for (const ev of ["lesson_started", "lesson_completed", "self_submitted", "srs_done", "day_active", "reminder_sent", "ai_self_verdict", "onboarding_path", "remedial_inserted"]) {
    if (!(bot + ai + onb).includes(ev)) err("C0", `нет события ${ev}`);
  }
  if (!ai.includes("ai_fallback")) err("C0", "нет ai_fallback");
  if (!ai.includes("ai_cache") && !db.includes("ai_cache")) err("C0", "нет ai_cache");
  if (!db.includes("plan_json")) err("C0", "нет plan_json");
  const p = "docs/SCHEMA_example.json";
  if (!existsSync(p)) err("C0", "нет docs/SCHEMA_example.json");
  else {
    try {
      const j = JSON.parse(readFileSync(p, "utf8"));
      for (const f of ["id", "title_zh", "words", "grammar", "goals", "builder", "drill", "self", "noticing", "si", "grammarEx", "summary"]) if (!(f in j)) err("C0", `SCHEMA_example нет ${f}`);
      for (const g of GOALS) {
        const gc = j.goals?.[g];
        if (!gc) { err("C0", `SCHEMA_example нет goal ${g}`); continue; }
        for (const f of ["situation", "dialogue", "gist", "comprehension", "anchors"]) if (!(f in gc)) err("C0", `SCHEMA_example goal ${g} без ${f}`);
      }
    } catch (e) { err("C0", `SCHEMA_example не парсится: ${(e as Error).message}`); }
  }
}

setTimeout(() => {
  if (errors.length) {
    const by = new Map<string, number>();
    for (const e of errors) { const c = e.match(/^\[([^\]]+)\]/)?.[1] ?? "?"; by.set(c, (by.get(c) ?? 0) + 1); }
    console.error(`VALIDATE FAIL: ${errors.length}`);
    for (const [c, n] of [...by].sort()) console.error(`  [${c}] ${n}`);
    for (const e of errors.slice(0, 500)) console.error(" - " + e);
    process.exit(1);
  }
  console.log(`VALIDATE OK: уроков ${MICRO.length}, слов ${totalWords}, POOLS ${Object.keys(POOLS).length}`);
  process.exit(0);
}, 200);
