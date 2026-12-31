// src/content.ts — схема контента урока v4 (материализация из curriculum + base-диалогов).
// 4 варианта цели: situation, dialogue, comprehension, anchors (правило→строка, слово→строка).
// Общие поля: words с якорями, grammar (ровно 1), builder, drill[3], self.accepts, grammarEx, summary.
import { pinyin } from "pinyin-pro";
import { MICRO, WORD_INDEX, microById, allowedUpTo, type W, type G } from "./data/bot/curriculum.js";
import { CONTENT, GOALS, type Goal, type BaseLine } from "./data/bot/lessons_content.js";
import { hash, rotate, pickN, esc } from "./ui.js";
import { lessonOrder } from "./order.js";

export interface DialogueLine { speaker: string; zh: string; py: string; ru: string; }
export interface ComprehensionQ { q_ru: string; options_ru: [string, string, string]; correct_index: number; }
export interface GoalContent {
  situation: string;
  dialogue: DialogueLine[];
  comprehension: ComprehensionQ[];
  anchors: { rule: string; words: Record<string, string> };
}
export interface DrillStep { prompt_ru: string; tokens: string[]; answer: string[]; g: string; }
export interface SelfItem { q_ru: string; q_zh: string; a_zh: string; a_ru: string; accepts: string[]; }
export interface GrammarEx { id: string; correct: string; wrong: string[]; }
export interface LessonV4 {
  id: string;
  parent: number;
  title_zh: string;
  title_ru: string;
  focus: string;
  words: { zh: string; py: string; ru: string; anchor: string }[];
  grammar: G;
  ruleAnchor: string;
  goals: Record<Goal, GoalContent>;
  builder: { prompt_ru: string; tokens: string[]; answer: string[]; g: string };
  drill: DrillStep[];
  self: SelfItem;
  grammarEx: GrammarEx;
  summary: string;
}

export const ALL_ZH: Set<string> = new Set(Object.values(WORD_INDEX).map((w) => w[0]));
const MAX_WLEN = Math.max(...Object.keys(WORD_INDEX).map((k) => k.slice(1).length));

export function tokenizeZh(s: string, allow?: Set<string>): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (!/[\u3400-\u9fff]/.test(ch)) {
      if (out.length === 0) return null;
      out[out.length - 1] += ch;
      i++;
      continue;
    }
    let done = false;
    for (let len = Math.min(MAX_WLEN, s.length - i); len >= 1; len--) {
      const w = s.slice(i, i + len);
      if (ALL_ZH.has(w) && (!allow || allow.has(w))) { out.push(w); i += len; done = true; break; }
    }
    if (!done) return null;
  }
  return out;
}

export function autoPy(zh: string): string {
  return pinyin(zh, { toneType: "symbol", type: "array", nonZh: "removed" }).join(" ");
}

const SIT_PREFIX: Record<Goal, string> = {
  travel: "Ты в поездке.",
  work: "Ты на работе.",
  study: "Ты на учёбе.",
  self: "Ты говоришь о себе.",
};

/** Общее для всех 4 целей множество слов: пересечение префиксов всех 4 порядков + слова урока. */
export function commonAllowed(microId: string): Set<string> {
  const id = microId;
  const order = GOAL_ORDER_SAFE();
  const inter = new Set<string>();
  for (const goal of GOALS) {
    const ord = order(goal);
    const idx = ord.indexOf(id);
    const prefix = new Set(ord.slice(0, idx + 1));
    if (goal === "travel") for (const x of prefix) inter.add(x);
    else for (const x of [...inter]) if (!prefix.has(x)) inter.delete(x);
  }
  return new Set(MICRO.filter((m) => inter.has(m.id)).flatMap((m) => m.words.map((w) => w[0])));
}

/** Ленивый доступ к lessonOrder (разрывает цикл импорта fsm↔content). */
let _orderFn: ((goal: string) => string[]) | null = null;
export function setOrderFn(fn: (goal: string) => string[]): void { _orderFn = fn; }
const GOAL_ORDER_SAFE = () => _orderFn ?? lessonOrder;

function pairOrder(base: BaseLine[], goal: Goal): BaseLine[] {
  // base = пары Q/A (нечётное кол-во реплик допустимо в конце).
  const pairs: BaseLine[][] = [];
  for (let i = 0; i < base.length; i += 2) pairs.push(base.slice(i, i + 2));
  const swapped = goal === "study" || goal === "self";
  const rot = goal === "work" || goal === "self" ? 1 : 0;
  const ordered = rotate(pairs, rot).flat();
  return swapped ? ordered.map((l) => ({ ...l, s: l.s === "А" ? "Б" : "А" } as BaseLine)) : ordered;
}

function makeComprehension(lines: DialogueLine[], seed: string): ComprehensionQ[] {
  const rus = lines.map((l) => l.ru);
  let qIdx = 0;
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].ru.includes("?") && lines[i + 1].speaker !== lines[i].speaker) { qIdx = i; break; }
  }
  const qLine = lines[qIdx];
  const aLine = lines[qIdx + 1] ?? lines[lines.length - 1];
  const correctRu = aLine.ru;
  const pool = [...new Set(rus.filter((r) => r !== correctRu))];
  const distract = pickN(pool, 2, seed + "comp");
  while (distract.length < 2) distract.push(["Хорошо.", "Спасибо.", "Нет."][distract.length % 3]);
  const opts = [correctRu, distract[0], distract[1]];
  const order = hash(seed + "comp-ord") % 3;
  return [{
    q_ru: `Что отвечает ${aLine.speaker === "А" ? "А" : "Б"} на «${qLine.ru.replace(/\?$/, "")}»?`,
    options_ru: rotate(opts, order) as [string, string, string],
    correct_index: (3 - order) % 3,
  }];
}

type Op = (t: string[]) => string[] | null;
function swapPronoun(allowed: Set<string>): Op {
  const map: Record<string, string[]> = {
    "我": ["你", "他", "她"], "你": ["他", "我", "她"], "他": ["她", "你", "我"], "她": ["他", "你", "我"],
    "我们": ["你们", "他们"], "你们": ["他们", "我们"], "他们": ["她们", "你们"], "她们": ["他们", "我们"],
  };
  return (t) => {
    for (let i = 0; i < t.length; i++) {
      for (const r of map[t[i]] ?? []) {
        if (allowed.has(r) && r !== t[i]) { const c = [...t]; c[i] = r; return c; }
      }
    }
    return null;
  };
}
function swapPolarity(allowed: Set<string>): Op {
  return (t) => {
    const iNo = t.indexOf("没有");
    if (iNo >= 0 && allowed.has("有")) { const c = [...t]; c[iNo] = "有"; return c; }
    const iYou = t.indexOf("有");
    if (iYou >= 0 && allowed.has("没有")) { const c = [...t]; c[iYou] = "没有"; return c; }
    const iBu = t.indexOf("不");
    if (iBu >= 0) { const c = t.filter((_, x) => x !== iBu); return c.length ? c : null; }
    const verbs = ["是", "喜欢", "要", "能", "会", "想", "在", "太"];
    if (allowed.has("不")) {
      for (let i = 0; i < t.length; i++) if (verbs.includes(t[i])) { const c = [...t]; c.splice(i, 0, "不"); return c; }
    }
    return null;
  };
}
function toggleParticle(allowed: Set<string>, p: "吗" | "吧" | "呢"): Op {
  return (t) => {
    const idx = t.indexOf(p);
    if (idx >= 0) { const c = t.filter((_, x) => x !== idx); return c.length >= 2 ? c : null; }
    if (!allowed.has(p)) return null;
    if (t.some((x) => ["什么", "谁", "哪", "哪里", "哪儿", "多少", "怎么", "怎么样", "几"].includes(x))) return null;
    return [...t, p];
  };
}
function swapNumber(allowed: Set<string>): Op {
  const map: Record<string, string[]> = {
    "一": ["二", "三"], "二": ["两", "三"], "两": ["三", "二"], "三": ["四", "五"], "四": ["五", "六"],
    "五": ["六", "七"], "六": ["七", "八"], "七": ["八", "九"], "八": ["九", "十"], "十": ["九", "八"],
  };
  return (t) => {
    for (let i = 0; i < t.length; i++) {
      for (const r of map[t[i]] ?? []) {
        if (allowed.has(r)) { const c = [...t]; c[i] = r; return c; }
      }
    }
    return null;
  };
}
function swapOwnWord(allowed: Set<string>, own: string[]): Op {
  return (t) => {
    for (let i = 0; i < t.length; i++) {
      if (!own.includes(t[i])) continue;
      for (const r of own) {
        if (r !== t[i] && allowed.has(r) && !t.includes(r)) { const c = [...t]; c[i] = r; return c; }
      }
    }
    return null;
  };
}

export function slotDiff(a: string[], b: string[]): number {
  // edits: replace/insert/delete одного токена = 1 изменение слота; вычисляем Левенштейном по токенам.
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

function buildDrill(m: { id: string; grammar: G[]; words: W[] }, answer: string[], allowed: Set<string>, ownAllowed: Set<string>, rule: G): DrillStep[] {
  const own = [...ownAllowed];
  const ops: Op[] = [
    swapPronoun(allowed), swapPolarity(allowed), toggleParticle(allowed, "吗"), toggleParticle(allowed, "吧"),
    toggleParticle(allowed, "呢"), swapNumber(allowed), swapOwnWord(allowed, own),
  ];
  const steps: string[][] = [answer];
  for (const op of ops) {
    if (steps.length >= 3) break;
    const cur = steps[steps.length - 1];
    const nxt = op(cur);
    if (!nxt) continue;
    if (nxt.join("") === cur.join("")) continue;
    if (slotDiff(cur, nxt) !== 1) continue;
    if (steps.some((s) => s.join("") === nxt.join(""))) continue;
    if (!nxt.every((t) => allowed.has(t) || ownAllowed.has(t))) continue;
    steps.push(nxt);
  }
  // добивка: если не хватило — мягкая замена последнего токена на известное слово
  while (steps.length < 3) {
    const cur = steps[steps.length - 1];
    let added = false;
    for (const w of [...own, ...allowed]) {
      if (cur.includes(w)) continue;
      const c = [...cur];
      c[c.length - 1] = w;
      if (slotDiff(cur, c) === 1 && !steps.some((s) => s.join("") === c.join(""))) { steps.push(c); added = true; break; }
    }
    if (!added) break;
  }
  const prompts = ["Повтори модель", "Замени один слот", "Замени ещё один слот"];
  return steps.map((s, i) => ({
    prompt_ru: `${prompts[i] ?? "Замени слот"}: «${m.grammar[0].ru}»`,
    tokens: s,
    answer: s,
    g: rule.id,
  }));
}

function genWrongs(correct: string, tokens: string[], allowed: Set<string>, rule: G): string[] {
  const cands: string[] = [];
  const add = (t: string[] | null) => {
    if (!t || t.length === 0) return;
    const s = t.join("");
    if (s === correct) return;
    if (!t.every((x) => allowed.has(x))) return;
    const dm = s.match(/([\u3400-\u9fff])\1/);
    if (dm && !["妈", "爸", "谢", "哥", "弟", "姐", "妹"].includes(dm[1])) return;
    if (!cands.includes(s)) cands.push(s);
  };
  if (tokens.length >= 2) {
    const sw = [...tokens]; [sw[0], sw[1]] = [sw[1], sw[0]]; add(sw);
    add([...tokens.slice(1), tokens[0]]);
    add([tokens[tokens.length - 1], ...tokens.slice(0, -1)]);
  }
  const last = tokens[tokens.length - 1];
  if (["吗", "吧", "呢"].includes(last)) {
    add([last, ...tokens.slice(0, -1)]);
    add([...tokens.slice(0, -1), runeParticle(last, allowed)]);
  }
  if (tokens.includes("有")) { const c = [...tokens]; c[c.indexOf("有")] = "没有"; add(c); }
  if (tokens.includes("没有")) { const c = [...tokens]; c[c.indexOf("没有")] = "有"; add(c); }
  if (tokens.includes("是") && allowed.has("不")) {
    const c = [...tokens]; c.splice(c.indexOf("是"), 0, "不"); add(c);
  }
  if (tokens.includes("两") && allowed.has("二")) { const c = [...tokens]; c[c.indexOf("两")] = "二"; add(c); }
  if (tokens.includes("二") && allowed.has("两")) { const c = [...tokens]; c[c.indexOf("二")] = "两"; add(c); }
  // порядок слов: последний перед первым, перестановка хвоста
  if (tokens.length >= 3) {
    add([...tokens.slice(0, -2), tokens[tokens.length - 1], tokens[tokens.length - 2]]);
    add([tokens[0], tokens[2], tokens[1], ...tokens.slice(3)]);
  }
  // добор: замена токена известным словом (ошибка выбора слова/порядка)
  if (cands.length < 3) {
    const otherTitles = new Set(MICRO.map((x) => x.title_zh));
    const pool = [...allowed].filter((w) => !tokens.includes(w));
    for (const w of pool) {
      if (cands.length >= 3) break;
      for (let i = tokens.length - 1; i >= 0 && cands.length < 3; i--) {
        const c = [...tokens];
        c[i] = w;
        const joined = c.join("");
        if (otherTitles.has(joined)) continue;
        add(c);
      }
    }
  }
  return cands.slice(0, 3);
}
function runeParticle(p: string, allowed: Set<string>): string {
  for (const x of ["吗", "呢", "吧"]) if (x !== p && allowed.has(x)) return x;
  return p;
}

const VERB_TOKENS = new Set(["是", "喜欢", "要", "能", "会", "想", "在", "爱", "穿", "吃", "喝", "看", "听", "说", "写", "买", "卖", "住", "开", "坐", "来", "去", "到", "唱", "玩", "工作", "学习", "上班", "休息", "下雨", "下雪", "生病", "看病", "做饭", "给", "知道"]);
const ADJ_TOKENS = new Set(["大", "小", "新", "冷", "热", "便宜", "贵", "漂亮", "好看", "好吃", "好听", "好玩儿", "忙", "高兴", "好"]);

function negVariant(title: string): string | null {
  const toks = tokenizeZh(title);
  if (!toks) return null;
  const QWORDS = new Set(["什么", "谁", "哪", "哪里", "哪儿", "多少", "怎么", "怎么样", "几", "哪个", "哪些"]);
  if (toks.some((t) => QWORDS.has(t))) return null;
  if (toks.includes("没有")) return toks.map((t) => (t === "没有" ? "有" : t)).join("");
  if (toks.includes("有")) return toks.map((t) => (t === "有" ? "没有" : t)).join("");
  if (toks.includes("太")) {
    const c = toks.map((t) => (t === "太" ? "不太" : t));
    if (c[c.length - 1] === "了") c.pop();
    return c.join("");
  }
  if (toks.includes("很")) return toks.map((t) => (t === "很" ? "不" : t)).join("");
  if (toks.includes("正在")) {
    const i = toks.indexOf("正在");
    return [...toks.slice(0, i), "没有", ...toks.slice(i + 1)].join("");
  }
  for (let i = 0; i < toks.length; i++) {
    if (VERB_TOKENS.has(toks[i]) || ADJ_TOKENS.has(toks[i])) {
      if (toks[i - 1] === "不") return null;
      const hasLe = toks.includes("了");
      const base = toks.filter((t) => t !== "了" && t !== "呢");
      const idx = base.indexOf(toks[i]);
      if (hasLe) {
        const c = [...base];
        c.splice(idx, 0, "没有");
        return c.join("");
      }
      const c = [...base];
      c.splice(idx, 0, "不");
      return c.join("");
    }
  }
  return null;
}

export function isNegatableTitle(title: string): boolean {
  return negVariant(title) !== null;
}

const NON_OBJECT = new Set(["一","二","两","三","四","五","六","七","八","九","十","百","千","零","半","一半","个","口","几","岁","分","分钟","小时","点","元","块","件","本","只","第"]);

function buildSelf(m: { title_zh: string; title_ru: string; words: W[] }, allowed: Set<string>, rule: G, override?: LessonV4["self"]): SelfItem {
  if (override) return override;
  const a = m.title_zh;
  const accepts: string[] = [a];
  const add = (x: string | null | undefined) => {
    if (!x || x === a || accepts.includes(x)) return;
    if (tokenizeZh(x, allowed)) accepts.push(x);
  };
  add(negVariant(a));
  const toks = tokenizeZh(a) ?? [];
  const contentWords = m.words.map((w) => w[0]).filter((z) => !/particle|частиц|суффикс/.test(z) && z !== "没有" && !NON_OBJECT.has(z));
  if (toks.includes("有")) {
    for (const w of contentWords) {
      if (a.includes(w)) continue;
      add(a.replace(/有[^，。]*/, "有" + w));
      add("我没有" + w);
      if (accepts.length >= 8) break;
    }
  }
  if (toks.includes("也")) add(a.replace("也", ""));
  const nums = ["一", "二", "两", "三", "四", "五", "六", "七", "八", "九", "十"];
  for (const t of toks) {
    if (!nums.includes(t)) continue;
    for (const n of nums) {
      if (n !== t && allowed.has(n)) add(a.replace(t, n));
      if (accepts.length >= 8) break;
    }
  }
  if (/^我/.test(a)) {
    for (const p of ["他", "她"]) if (allowed.has(p)) add(p + a.slice(1));
  }
  if (!/[吗呢吧]$/.test(a) && allowed.has("吗")) add(a + "吗");
  if (a.endsWith("了")) add(a.slice(0, -1));
  if (accepts.length < 3 && a.startsWith("好")) add("好");
  if (accepts.length < 3 && allowed.has("谢谢")) add(a + "，谢谢");
  if (accepts.length < 3) add("好");
  return {
    q_ru: `Скажи о себе или о вымышленном герое: «${m.title_ru}».`,
    q_zh: a,
    a_zh: a,
    a_ru: m.title_ru,
    accepts: [...new Set(accepts)].slice(0, 8),
  };
}

const _cache = new Map<string, LessonV4>();

export function lessonV4(microId: string): LessonV4 {
  const cached = _cache.get(microId);
  if (cached) return cached;
  const m = microById(microId);
  if (!m) throw new Error(`unknown micro ${microId}`);
  const data = CONTENT[microId];
  if (!data) throw new Error(`no content ${microId}`);
  const rule = m.grammar[0];
  const allowed = new Set(allowedUpTo(microId).words.map((w) => w.zh));
  const common = commonAllowed(microId);
  for (const [zh] of m.words) common.add(zh);

  const goals = {} as Record<Goal, GoalContent>;
  for (const goal of GOALS) {
    const lines0 = pairOrder(data.base, goal);
    const lines: DialogueLine[] = lines0.map((l) => ({ speaker: l.s, zh: l.zh, py: autoPy(l.zh), ru: l.ru }));
    const joined = lines.map((l) => l.zh).join("");
    const anchorsWords: Record<string, string> = {};
    for (const [zh] of m.words) {
      const line = lines.find((l) => l.zh.includes(zh))?.zh ?? "";
      anchorsWords[zh] = line;
    }
    const ruleLine = lines.find((l) => l.zh.includes(m.title_zh))?.zh
      ?? lines.find((l) => l.zh.includes(rule.zh))?.zh ?? joined;
    goals[goal] = {
      situation: `${SIT_PREFIX[goal]} ${data.situation}`,
      dialogue: lines,
      comprehension: data.comp ? [...data.comp] : makeComprehension(lines, microId + goal),
      anchors: { rule: ruleLine, words: anchorsWords },
    };
  }

  const firstGoalLines = goals.self.dialogue;
  const titleTokens = tokenizeZh(m.title_zh) ?? [m.title_zh];
  const builder = { prompt_ru: `Собери: «${m.title_ru}»`, tokens: titleTokens, answer: titleTokens, g: rule.id };
  const drill = data.drill && data.drill.length === 3
    ? data.drill
    : buildDrill(m, titleTokens, common, new Set(m.words.map((w) => w[0])), rule);
  const self = buildSelf(m, common, rule, data.self);
  const wrong = genWrongs(m.title_zh, titleTokens, common, rule);
  const grammarEx: GrammarEx = { id: rule.id, correct: m.title_zh, wrong };
  const wordAnchor = goals.self.anchors.words;
  const res: LessonV4 = {
    id: m.id,
    parent: m.parent,
    title_zh: m.title_zh,
    title_ru: m.title_ru,
    focus: m.focus,
    words: m.words.map(([zh, py, ru]) => ({ zh, py, ru, anchor: wordAnchor[zh] ?? "" })),
    grammar: rule,
    ruleAnchor: goals.self.anchors.rule,
    goals,
    builder,
    drill,
    self,
    grammarEx,
    summary: m.title_ru,
  };
  _cache.set(microId, res);
  return res;
}

// Совместимость для старых импортов (bot/homework/validate):
export const GRAMMAR_EX: Record<string, GrammarEx> = {};
for (const m of MICRO) {
  try { const v = lessonV4(m.id); GRAMMAR_EX[v.grammar.id] = v.grammarEx; } catch { /* ignore */ }
}
export { GOALS };
export type { Goal };
export const LESSON_DATA = CONTENT;
export const ESC = esc;
