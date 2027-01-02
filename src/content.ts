// src/content.ts — схема контента урока v7 (материализация из curriculum + goals/*.json).
// ОДИН канонический диалог на урок (situation, dialogue, gist, stage1, detail, anchors);
// цель — только flavor (роль партнёра в SELF + строка-фрейм); слова с якорями
// и компонентами, 1 правило + noticing, builder, structured input (si), drill с
// interleaving и финальной трансформацией, SELF — мини-ролевая на 2 хода.
// i+1 = канонический префикс MICRO + слова урока.
import { createHash } from "node:crypto";
import { pinyin } from "pinyin-pro";
import { MICRO, WORD_INDEX, PROPER, microById, allowedUpTo, type W, type G } from "./data/bot/curriculum.js";
import { CONTENT, type Line, type SiData, type Stage1Data } from "./data/bot/lessons_content.js";
import { charHint, hasComponents } from "./data/bot/components.js";
import { CAST_BY_KEY, type CastCard } from "./data/bot/cast.js";
import { hash, rotate, pickN, esc } from "./ui.js";

export type Goal = "travel" | "work" | "study" | "self";
export const GOALS: Goal[] = ["travel", "work", "study", "self"];

export interface DialogueLine { speaker: "А" | "Б"; zh: string; py: string; ru: string; }
export interface GistQ { q_ru: string; options_ru: [string, string, string]; correct_index: number; }
export interface ComprehensionQ { q_ru: string; options_ru: [string, string, string]; correct_index: number; }
export interface Stage1Q { word: string; q_ru: string; options: [string, string, string]; correct_index: number; }
export interface GoalContent {
  situation: string;
  dialogue: DialogueLine[];
  gist: GistQ;
  stage1: Stage1Q;
  comprehension: ComprehensionQ[];
  anchors: { rule: string; words: Record<string, string> };
  /** flow v8 (Блок 2): «💡 Совет Вики» после текста; событийная дуга; каст-роли. */
  tip_ru: string;
  event: { setup: string; twist: string; resolution: string };
  cast?: [string, string];
}
export interface WordV5 { zh: string; py: string; ru: string; anchor: string; components: { ch: string; hint: string; real: boolean }[]; }
export interface NoticingQ { q_ru: string; options_ru: [string, string, string]; correct_index: number; }
export interface SiV5 {
  stimulus_zh: string; stimulus_py: string; audio_ref: string;
  options_ru: [string, string, string]; correct_index: number; target_form: string; why_ru: string;
}
export interface DrillStep { prompt_ru: string; tokens: string[]; answer: string[]; g: string; kind: "slot" | "transform"; }
export interface RoleTurn {
  role: string;
  bot_zh: string; bot_ru: string;
  prompt_ru: string; skeleton: string;
  a_zh: string; a_ru: string; accepts: string[];
  recast_zh: string; recast_ru: string;
  react_zh: string; react_ru: string;
}
export interface SelfV5 {
  a_zh: string; a_ru: string; skeleton: string; accepts: string[];
  turns: [RoleTurn, RoleTurn];
}
export interface GrammarEx { id: string; correct: string; wrong: string[]; }
export interface LessonV5 {
  id: string; parent: number; title_zh: string; title_ru: string; focus: string;
  words: WordV5[]; grammar: G; ruleAnchor: string;
  text: GoalContent;
  noticing: NoticingQ;
  builder: { prompt_ru: string; tokens: string[]; answer: string[]; g: string };
  si: SiV5;
  drill: DrillStep[];
  self: SelfV5;
  grammarEx: GrammarEx;
  summary: string;
}

/** Роль партнёра в SELF-ролевой и строка-фрейм (goal = flavor, flow v7). */
export const GOAL_ROLE: Record<Goal, { role: string; bot_zh: string; bot_ru: string; action: string }> = {
  travel: { role: "портье в отеле", bot_zh: "你好！", bot_ru: "Здравствуйте!", action: "Скажи портье" },
  work: { role: "коллега", bot_zh: "你好！", bot_ru: "Привет!", action: "Скажи коллеге" },
  study: { role: "однокурсник", bot_zh: "你好！", bot_ru: "Привет!", action: "Скажи однокурснику" },
  self: { role: "друг", bot_zh: "你好！", bot_ru: "Привет!", action: "Скажи другу" },
};
export const GOAL_FRAME: Record<Goal, string> = {
  travel: "Общаемся, как в поездке.",
  work: "Общаемся, как на работе.",
  study: "Общаемся, как однокурсники.",
  self: "Общаемся, как друзья.",
};

// PROPER (имена каста/города) — токены i+1 с первого урока (flow v8).
export const ALL_ZH: Set<string> = new Set([
  ...Object.values(WORD_INDEX).map((w) => w[0]),
  ...PROPER.map((w) => w[0]),
]);
const MAX_WLEN = Math.max(
  ...Object.keys(WORD_INDEX).map((k) => k.slice(1).length),
  ...PROPER.map((w) => w[0].length),
);
const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");
const keyOfA = (text: string) => sha1("A\u0000" + text);

export function tokenizeZh(s: string, allow?: Set<string>): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (!/[\u3400-\u9fff]/.test(ch)) { i++; continue; }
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

/** i+1 v7: канонический префикс — слова всех уроков MICRO до данного (без слов урока). */
export function commonAllowed(microId: string): Set<string> {
  const idx = MICRO.findIndex((m) => m.id === microId);
  if (idx < 0) return new Set(PROPER.map((w) => w[0]));
  const out = new Set(PROPER.map((w) => w[0]));
  for (const m of MICRO.slice(0, idx)) for (const [zh] of m.words) out.add(zh);
  return out;
}

const OTHER_RU: string[] = ["Хорошо.", "Спасибо.", "Привет!", "До свидания.", "Понятно.", "Ладно.", "Всё в порядке."];

function makeDetailComprehension(lines: DialogueLine[], seed: string): ComprehensionQ[] {
  const rus = lines.map((l) => l.ru);
  let qIdx = -1;
  for (let i = 0; i < lines.length - 1; i++) {
    if (/[?？]/.test(lines[i].ru) && lines[i + 1].speaker !== lines[i].speaker) { qIdx = i; break; }
  }
  if (qIdx < 0) {
    for (let i = 0; i < lines.length - 1; i++) {
      if (/[?？]/.test(lines[i].zh) && lines[i + 1].speaker !== lines[i].speaker) { qIdx = i; break; }
    }
  }
  const qLine = qIdx >= 0 ? lines[qIdx] : lines[0];
  const aLine = qIdx >= 0 ? lines[Math.min(qIdx + 1, lines.length - 1)] : lines[lines.length - 1];
  const correctRu = aLine.ru;
  const pool = [...new Set(rus.filter((r) => r !== correctRu))];
  const distract = pickN(pool, 2, seed + "detail");
  for (const f of OTHER_RU) {
    if (distract.length >= 2) break;
    if (f !== correctRu && !distract.includes(f)) distract.push(f);
  }
  const opts = [correctRu, distract[0], distract[1]] as [string, string, string];
  const order = hash(seed + "detail-ord") % 3;
  const rotated = rotate(opts, order) as [string, string, string];
  return [{
    q_ru: `Что отвечает ${aLine.speaker === "А" ? "А" : "Б"} на «${(qIdx >= 0 ? qLine.ru : lines[0].ru).replace(/\?$/, "")}»?`,
    options_ru: rotated,
    correct_index: (3 - order) % 3,
  }];
}

const VERBS_NEG = ["是", "喜欢", "能", "会", "想", "要", "正在", "在", "爱", "穿", "吃", "喝", "看", "听", "说", "写", "买", "卖", "住", "开", "坐", "来", "去", "到", "唱", "玩", "工作", "学习", "上班", "休息", "给", "知道", "做", "叫"];
const ADJ_NEG = ["大", "小", "新", "冷", "热", "便宜", "贵", "漂亮", "好看", "好吃", "好听", "好玩儿", "忙", "高兴", "好"];

function transformTokens(tokens: string[], allowed: Set<string>): { tokens: string[]; kindLabel: string } | null {
  const has = (t: string) => tokens.includes(t);
  if (has("有") && allowed.has("没有")) return { tokens: tokens.map((t) => (t === "有" ? "没有" : t)), kindLabel: "отрицание" };
  if (has("没有") && allowed.has("有")) {
    return { tokens: tokens.map((t) => (t === "没有" ? "有" : t)), kindLabel: "утверждение" };
  }
  if (has("是") && allowed.has("不")) {
    const i = tokens.indexOf("是"); const c = [...tokens]; c.splice(i, 0, "不");
    return { tokens: c, kindLabel: "отрицание" };
  }
  if (has("正在") && allowed.has("没有")) {
    return { tokens: tokens.map((t) => (t === "正在" ? "没有" : t)), kindLabel: "отрицание" };
  }
  const last = tokens[tokens.length - 1];
  if (has("了") && allowed.has("吗") && !["吗", "呢", "吧"].includes(last)) {
    return { tokens: [...tokens, "吗"], kindLabel: "вопрос" };
  }
  const hasSubject = tokens.some((t) => ["我", "你", "他", "她", "我们", "你们", "他们", "她们"].includes(t));
  if (!hasSubject && allowed.has("吗") && !["吗", "呢", "吧"].includes(last) && !tokens.some((t) => QWORDS.has(t))) {
    return { tokens: [...tokens, "吗"], kindLabel: "вопрос" };
  }
  for (const v of VERBS_NEG) {
    if (has(v) && allowed.has("不")) {
      const i = tokens.indexOf(v);
      if (tokens[i - 1] !== "不") { const c = [...tokens]; c.splice(i, 0, "不"); return { tokens: c, kindLabel: "отрицание" }; }
    }
  }
  for (const a of ADJ_NEG) {
    if (has(a) && allowed.has("不")) {
      const i = tokens.indexOf(a);
      if (tokens[i - 1] === "很") { const c = [...tokens]; c[i - 1] = "不"; return { tokens: c, kindLabel: "отрицание" }; }
      if (tokens[i - 1] !== "不") { const c = [...tokens]; c.splice(i, 0, "不"); return { tokens: c, kindLabel: "отрицание" }; }
    }
  }
  if (["吗", "呢", "吧"].includes(last)) {
    const c = tokens.slice(0, -1);
    if (c.length >= 1) return { tokens: c, kindLabel: "утверждение" };
  }
  const QW = ["什么", "谁", "哪", "哪里", "哪儿", "多少", "怎么", "怎么样", "几", "哪个", "哪些"];
  const qIdx = tokens.findIndex((t) => QW.includes(t));
  if (qIdx >= 0) {
    const replacements = ["好", "人", "中国", "家", "有"];
    for (const r of replacements) {
      if (!allowed.has(r) || tokens.includes(r)) continue;
      const c = [...tokens]; c[qIdx] = r;
      if (tokenizeZh(c.join(""), allowed)) return { tokens: c, kindLabel: "утверждение" };
    }
  }
  if (allowed.has("吗") && !["吗", "呢", "吧"].includes(last) && qIdx < 0 && !tokens.some((t) => QW.includes(t))) {
    return { tokens: [...tokens, "吗"], kindLabel: "вопрос" };
  }
  return null;
}

export function slotDiff(a: string[], b: string[]): number {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

function interleaveStep(base: string[], microIdx: number, allowed: Set<string>, own: Set<string>): string[] | null {
  const prev = microIdx > 0 ? MICRO[microIdx - 1] : null;
  const prevWords = prev ? prev.words.filter((w) => allowed.has(w[0]) && !own.has(w[0])).map((w) => w[0]) : [];
  const candidates: string[][] = [];
  const trySub = (i: number, repl: string) => {
    if (!repl || repl === base[i]) return;
    const c = [...base]; c[i] = repl;
    if (!c.every((t) => allowed.has(t))) return;
    if (slotDiff(base, c) !== 1) return;
    if (!tokenizeZh(c.join(""), allowed)) return;
    candidates.push(c);
  };
  for (const pw of prevWords) {
    for (let i = base.length - 1; i >= 0; i--) {
      if (own.has(base[i]) && !["我", "你", "他", "她", "是", "不", "很", "的"].includes(base[i])) trySub(i, pw);
    }
  }
  const pron: Record<string, string[]> = { "我": ["他", "她", "你"], "你": ["我", "他"], "他": ["她", "我"], "她": ["他", "我"], "我们": ["他们", "你们"] };
  for (let i = 0; i < base.length; i++) for (const r of pron[base[i]] ?? []) if (allowed.has(r)) trySub(i, r);
  const nums: Record<string, string> = { "一": "二", "二": "三", "两": "三", "三": "四", "五": "六", "七": "八" };
  for (let i = 0; i < base.length; i++) if (nums[base[i]] && allowed.has(nums[base[i]])) trySub(i, nums[base[i]]);
  return candidates[0] ?? null;
}

// Блок 4: slot-шаг (i=0) рециклирует слово ПРЕДЫДУЩЕГО урока («Замени один слот
// (повторяем прошлое)» — заголовок ± 1 токен), финал — трансформация
// (вопрос/отрицание), ≠ builder. Без override (L05a/L05c/L14a): слова
// предыдущего урока не сочетаются с заголовком в 1-слотовом шаге — авто-шаг
// рециклирует более ранние слова (см. DRILL_RECYCLE_EXEMPT в validate.ts).
const DRILL_OVERRIDES: Record<string, { tokens: string[]; kind: "slot" | "transform" }[]> = {
  L01a: [{ tokens: ["你", "好"], kind: "slot" }, { tokens: ["你", "好", "吗"], kind: "transform" }],
  L01b: [{ tokens: ["你", "好", "吗"], kind: "slot" }, { tokens: ["不", "好", "吗"], kind: "transform" }],
  L01c: [{ tokens: ["没关系", "吧"], kind: "slot" }, { tokens: ["没关系", "吗"], kind: "transform" }],
  L02a: [{ tokens: ["您", "好"], kind: "slot" }, { tokens: ["您", "好", "吗"], kind: "transform" }],
  L02b: [{ tokens: ["他", "高兴"], kind: "slot" }, { tokens: ["他", "不", "高兴"], kind: "transform" }],
  L02c: [{ tokens: ["你们", "叫", "什么", "名字"], kind: "slot" }, { tokens: ["他们", "叫", "什么", "名字"], kind: "transform" }],
  L03c: [{ tokens: ["你", "朋友", "哪里", "人"], kind: "slot" }, { tokens: ["他", "朋友", "哪里", "人"], kind: "transform" }],
  L04a: [{ tokens: ["我", "有", "同学"], kind: "slot" }, { tokens: ["我", "没有", "同学"], kind: "transform" }],
  L04b: [{ tokens: ["没有", "呢"], kind: "slot" }, { tokens: ["没有", "吗"], kind: "transform" }],
  L04c: [{ tokens: ["爸爸", "三", "岁"], kind: "slot" }, { tokens: ["爸爸", "三", "岁", "吗"], kind: "transform" }],
  L05b: [{ tokens: ["今天", "三", "月"], kind: "slot" }, { tokens: ["今天", "三", "月", "吗"], kind: "transform" }],
  L06a: [{ tokens: ["我", "想", "说话"], kind: "slot" }, { tokens: ["我", "不", "想", "说话"], kind: "transform" }],
  L06b: [{ tokens: ["你", "的", "电话", "是", "一二三"], kind: "slot" }, { tokens: ["你", "的", "电话", "不", "是", "一二三"], kind: "transform" }],
  L06c: [{ tokens: ["我", "知道", "多少"], kind: "slot" }, { tokens: ["我", "知道", "吗"], kind: "transform" }],
  L07a: [{ tokens: ["现在", "唱", "歌"], kind: "slot" }, { tokens: ["现在", "不", "唱", "歌"], kind: "transform" }],
  L07b: [{ tokens: ["我", "现在", "很", "好"], kind: "slot" }, { tokens: ["我", "现在", "不", "好"], kind: "transform" }],
  L07c: [{ tokens: ["早上", "上班"], kind: "slot" }, { tokens: ["早上", "不", "上班"], kind: "transform" }],
  L07d: [{ tokens: ["晚上", "睡觉", "呢"], kind: "slot" }, { tokens: ["晚上", "睡觉", "吗"], kind: "transform" }],
  L08a: [{ tokens: ["我", "在", "公司"], kind: "slot" }, { tokens: ["我", "不", "在", "公司"], kind: "transform" }],
  L08d: [{ tokens: ["我", "能", "在", "那边"], kind: "slot" }, { tokens: ["我", "不", "能", "在", "那边"], kind: "transform" }],
  L09a: [{ tokens: ["房间", "里", "有", "学生"], kind: "slot" }, { tokens: ["房间", "里", "没有", "学生"], kind: "transform" }],
  L09b: [{ tokens: ["第", "一", "个", "小学生"], kind: "slot" }, { tokens: ["第", "一", "个", "小学生", "吗"], kind: "transform" }],
  L10a: [{ tokens: ["课", "很", "便宜"], kind: "slot" }, { tokens: ["课", "不", "便宜"], kind: "transform" }],
  L10b: [{ tokens: ["苹果", "便宜"], kind: "slot" }, { tokens: ["苹果", "不", "便宜"], kind: "transform" }],
  L10c: [{ tokens: ["这", "件", "衣服", "大"], kind: "slot" }, { tokens: ["这", "件", "衣服", "大", "吗"], kind: "transform" }],
  L10d: [{ tokens: ["这些", "苹果", "小"], kind: "slot" }, { tokens: ["这些", "苹果", "不", "小"], kind: "transform" }],
  L10e: [{ tokens: ["有些", "比", "我", "高"], kind: "slot" }, { tokens: ["有些", "比", "我", "高", "吗"], kind: "transform" }],
  L10f: [{ tokens: ["这个", "最", "干净"], kind: "slot" }, { tokens: ["这个", "最", "干净", "吗"], kind: "transform" }],
  L10g: [{ tokens: ["那个", "更", "好"], kind: "slot" }, { tokens: ["那个", "更", "好", "吗"], kind: "transform" }],
  L11a: [{ tokens: ["我", "更", "喜欢", "她"], kind: "slot" }, { tokens: ["我", "更", "喜欢", "她", "吗"], kind: "transform" }],
  L11b: [{ tokens: ["我", "正在", "穿", "衣服"], kind: "slot" }, { tokens: ["我", "没有", "穿", "衣服"], kind: "transform" }],
  L11c: [{ tokens: ["我", "爱", "猫"], kind: "slot" }, { tokens: ["我", "不", "爱", "猫"], kind: "transform" }],
  L12a: [{ tokens: ["现在", "又", "下雨", "了"], kind: "slot" }, { tokens: ["现在", "又", "下雨", "了", "吗"], kind: "transform" }],
  L12c: [{ tokens: ["太", "冷", "了"], kind: "slot" }, { tokens: ["不", "太", "冷", "了"], kind: "transform" }],
  L13a: [{ tokens: ["我", "渴", "可以", "喝", "水"], kind: "slot" }, { tokens: ["我", "渴", "可以", "喝", "水", "吗"], kind: "transform" }],
  L14b: [{ tokens: ["我", "坐", "车"], kind: "slot" }, { tokens: ["我", "不", "坐", "车"], kind: "transform" }],
  L14c: [{ tokens: ["火车", "都", "来", "了"], kind: "slot" }, { tokens: ["火车", "都", "来", "了", "吗"], kind: "transform" }],
  L15a: [{ tokens: ["我", "就", "坐", "车"], kind: "slot" }, { tokens: ["我", "就", "坐", "车", "吗"], kind: "transform" }],
};

function buildDrillV5(m: { id: string; grammar: G[]; words: W[] }, base: string[], common: Set<string>, rule: G): DrillStep[] {
  const ov = DRILL_OVERRIDES[m.id];
  if (ov) {
    return ov.map((s, i) => ({
      prompt_ru: s.kind === "slot" ? (i === 0 ? "Замени один слот (повторяем прошлое)" : "Замени один слот") : "Трансформация: утверждение → вопрос/отрицание",
      tokens: s.tokens, answer: s.tokens, g: rule.id, kind: s.kind,
    }));
  }
  const own = new Set(m.words.map((w) => w[0]));
  const allowed = new Set(common);
  for (const w of own) allowed.add(w);
  const trySub = (): string[] | null => {
    const pron: Record<string, string[]> = { "我": ["他", "她"], "你": ["我", "他"], "他": ["她", "我"], "她": ["他", "我"], "我们": ["他们"], "你们": ["他们"] };
    const nums: Record<string, string[]> = { "一": ["二", "三"], "二": ["三", "两"], "两": ["三"], "三": ["四"], "五": ["六"], "七": ["八"] };
    for (let i = 0; i < base.length; i++) {
      for (const r of [...(pron[base[i]] ?? []), ...(nums[base[i]] ?? [])]) {
        if (!allowed.has(r) || base.includes(r)) continue;
        const c = [...base]; c[i] = r;
        if (slotDiff(base, c) === 1 && tokenizeZh(c.join(""), allowed)) return c;
      }
    }
    return null;
  };
  const steps: { tokens: string[]; kind: "slot" | "transform" }[] = [];
  const sub = trySub();
  let cur = base;
  if (sub) { steps.push({ tokens: sub, kind: "slot" }); cur = sub; }
  const tr = transformTokens(cur, allowed);
  if (tr && slotDiff(cur, tr.tokens) === 1 && tr.tokens.join("") !== base.join("")) {
    steps.push({ tokens: tr.tokens, kind: "transform" });
  } else {
    // пробуем трансформировать напрямую base (2 шага: base -> transform)
    const tr2 = transformTokens(base, allowed);
    if (tr2 && tr2.tokens.join("") !== base.join("")) {
      steps.length = 0;
      steps.push({ tokens: base, kind: "slot" });
      steps.push({ tokens: tr2.tokens, kind: "transform" });
    }
  }
  if (steps.length === 1) steps.unshift({ tokens: base, kind: "slot" });
  return steps.slice(0, 3).map((s, i) => ({
    prompt_ru: s.kind === "slot"
      ? (i === 0 ? "Замени один слот (повторяем прошлое)" : "Замени один слот")
      : "Трансформация: утверждение → вопрос/отрицание",
    tokens: s.tokens,
    answer: s.tokens,
    g: rule.id,
    kind: s.kind,
  }));
}

const QWORDS = new Set(["什么", "谁", "哪", "哪里", "哪儿", "多少", "怎么", "怎么样", "几", "哪个", "哪些"]);
const VERB_TOKENS = new Set(["是", "喜欢", "要", "能", "会", "想", "在", "爱", "穿", "吃", "喝", "看", "听", "说", "写", "买", "卖", "住", "开", "坐", "来", "去", "到", "唱", "玩", "工作", "学习", "上班", "休息", "下雨", "下雪", "生病", "看病", "做饭", "给", "知道"]);
const ADJ_TOKENS = new Set(["大", "小", "新", "冷", "热", "便宜", "贵", "漂亮", "好看", "好吃", "好听", "好玩儿", "忙", "高兴", "好"]);
const NON_OBJECT = new Set(["一", "二", "两", "三", "四", "五", "六", "七", "八", "九", "十", "百", "千", "零", "半", "一半", "个", "口", "几", "岁", "分", "分钟", "小时", "点", "元", "块", "件", "本", "只", "第"]);

export function negVariant(title: string): string | null {
  const toks = tokenizeZh(title);
  if (!toks) return null;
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
      const c = [...base];
      c.splice(idx, 0, hasLe ? "没有" : "不");
      return c.join("");
    }
  }
  return null;
}

function questionVariant(title: string): string | null {
  const toks = tokenizeZh(title);
  if (!toks) return null;
  const last = toks[toks.length - 1];
  if (["吗", "呢", "吧"].includes(last)) {
    const c = toks.slice(0, -1);
    return c.length >= 2 ? c.join("") : null;
  }
  if (toks.some((t) => QWORDS.has(t))) return null;
  return title + "吗";
}

function buildAccepts(a: string, m: { words: W[] }, allowed: Set<string>): string[] {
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
      if (accepts.length >= 6) break;
    }
  }
  if (toks.includes("也")) add(a.replace("也", ""));
  const nums = ["一", "二", "两", "三", "四", "五", "六", "七", "八", "九", "十"];
  for (const t of toks) if (nums.includes(t)) for (const n of nums) if (n !== t && allowed.has(n)) {
    // «第两», «星期两» — не норма (второй = 第二, вторник = 星期二)
    const i = a.indexOf(t);
    if (n === "两" && ((i >= 1 && a[i - 1] === "第") || (i >= 2 && a.slice(i - 2, i) === "星期"))) continue;
    add(a.replace(t, n));
  }
  if (/^我/.test(a)) for (const p of ["他", "她"]) if (allowed.has(p)) add(p + a.slice(1));
  if (!/[吗呢吧]$/.test(a) && allowed.has("吗") && !toks.some((t) => QWORDS.has(t))) add(a + "吗");
  if (a.endsWith("了")) add(a.slice(0, -1));
  if (accepts.length < 3 && a.startsWith("好")) add("好");
  if (accepts.length < 3 && allowed.has("谢谢")) add(a + "，谢谢");
  if (accepts.length < 3) add("好");
  return [...new Set(accepts)].slice(0, 8);
}

function skeletonOf(a: string, m: { words: W[] }): string {
  const toks = tokenizeZh(a) ?? [];
  const own = new Set(m.words.map((w) => w[0]).filter((z) => !/particle|частиц|суффикс/.test(z) && z !== "没有" && !NON_OBJECT.has(z)));
  let idx = -1;
  for (let i = toks.length - 1; i >= 0; i--) if (own.has(toks[i])) { idx = i; break; }
  if (idx < 0) for (let i = toks.length - 1; i >= 0; i--) if (!["吗", "呢", "吧", "的", "了"].includes(toks[i])) { idx = i; break; }
  if (idx < 0) return "___";
  return [...toks.slice(0, idx), "___", ...toks.slice(idx + 1)].join("");
}

export interface SelfOverride { a_zh: string; a_ru: string; accepts: string[]; a2_zh?: string; a2_ru?: string }
const SELF_OVERRIDES: Record<string, SelfOverride> = {
  L01a: { a_zh: "你好，谢谢", a_ru: "Привет, спасибо", accepts: ["你好谢谢", "谢谢你", "你好", "谢谢"], a2_zh: "你好吗", a2_ru: "Как дела?" },
  L01b: { a_zh: "你好吗", a_ru: "Как дела?", accepts: ["你好吗", "你，好吗", "你好"], a2_zh: "你认识吗", a2_ru: "Ты её знаешь?" },
  L01c: { a_zh: "好吧", a_ru: "Ладно", accepts: ["好吧", "好吧，谢谢", "好", "你好"] , a2_zh: "不好吧", a2_ru: "Не очень" },

  L02c: { a_zh: "你叫什么名字", a_ru: "Как тебя зовут?", accepts: ["你叫什么名字", "你叫什么", "您叫什么名字", "你叫什么名字吗"], a2_zh: "你很高兴吗", a2_ru: "Ты рад?" },
  L03c: { a_zh: "你哪里人", a_ru: "Ты откуда?", accepts: ["你哪里人", "你是哪里人", "您哪里人", "你哪儿人"], a2_zh: "你是老师吗", a2_ru: "Ты учитель?" },
  L06b: { a_zh: "你的电话是多少", a_ru: "Какой у тебя номер телефона?", accepts: ["你的电话是多少", "你电话是多少", "您的电话是多少", "你的手机是多少"], a2_zh: "你打电话吗", a2_ru: "Ты звонишь?" },
  L07b: { a_zh: "现在很好", a_ru: "Сейчас всё хорошо", accepts: ["现在很好", "现在不好", "现在很好吗"], a2_zh: "现在不好", a2_ru: "Сейчас всё плохо" },
  L07c: { a_zh: "我上班", a_ru: "Я иду на работу", accepts: ["我上班", "我不上班", "他上班", "她上班", "我上班吗"], a2_zh: "我不上班", a2_ru: "Я не иду на работу" },
  L07d: { a_zh: "我睡觉呢", a_ru: "Я сейчас сплю", accepts: ["我睡觉呢", "他睡觉呢", "她睡觉呢"], a2_zh: "你睡觉吗", a2_ru: "Ты спишь?" },
  L08a: { a_zh: "我在这里", a_ru: "Я здесь", accepts: ["我在这里", "我不在这里", "他在这里", "她在这里", "我在这里吗"], a2_zh: "我不在这里", a2_ru: "Я не здесь" },
  L08b: { a_zh: "他在家里", a_ru: "Он дома", accepts: ["他在家里", "他不在家里", "他在家里吗"], a2_zh: "他不在家里", a2_ru: "Он не дома" },
  L08c: { a_zh: "我在这边", a_ru: "Я здесь", accepts: ["我在这边", "我不在这边", "他在这边", "她在这边", "我在这边吗"], a2_zh: "我不在这边", a2_ru: "Я не здесь" },
  L02a: { a_zh: "我们好", a_ru: "Мы в порядке", accepts: ["我们好", "我们不好"], a2_zh: "我们不好", a2_ru: "Не всё в порядке" },
  L02b: { a_zh: "很高兴", a_ru: "Очень рад", accepts: ["很高兴", "不高兴"], a2_zh: "不高兴", a2_ru: "Не рад" },
  L03a: { a_zh: "我是中国人", a_ru: "Я китаец", accepts: ["我是中国人", "我不是中国人"], a2_zh: "我不是中国人", a2_ru: "Я не китаец" },
  L04a: { a_zh: "我有家", a_ru: "У меня есть семья", accepts: ["我有家", "我没有家"], a2_zh: "我没有家", a2_ru: "У меня нет семьи" },
  L04d: { a_zh: "我有五个", a_ru: "У меня пять", accepts: ["我有五个", "我没有五个"], a2_zh: "我没有五个", a2_ru: "У меня нет пяти" },
  L04e: { a_zh: "我有两个孩子", a_ru: "У меня двое детей", accepts: ["我有两个孩子", "我没有两个孩子"], a2_zh: "我没有两个孩子", a2_ru: "У меня нет двух детей" },
  L05c: { a_zh: "我会说汉语", a_ru: "Я умею говорить по-китайски", accepts: ["我会说汉语", "我不会说汉语"], a2_zh: "我不会说汉语", a2_ru: "Я не умею говорить по-китайски" },
  L06a: { a_zh: "我想打电话", a_ru: "Я хочу позвонить", accepts: ["我想打电话", "我不想打电话"], a2_zh: "我不想打电话", a2_ru: "Я не хочу звонить" },
  L06c: { a_zh: "我知道", a_ru: "Я знаю", accepts: ["我知道", "我不知道"], a2_zh: "我不知道", a2_ru: "Я не знаю" },
  L08d: { a_zh: "你能在这里吗", a_ru: "Ты можешь быть здесь?", accepts: ["我能在这里吗", "我能在这里", "我不能在这里"], a2_zh: "我不能在这里", a2_ru: "Я не могу быть здесь" },
  L09a: { a_zh: "学校里有学生吗", a_ru: "В школе есть ученики?", accepts: ["学校里有学生", "学校里没有学生"], a2_zh: "学校里没有学生", a2_ru: "В школе нет учеников" },
  L09b: { a_zh: "我是第一个学生", a_ru: "Я первый студент", accepts: ["我是第一个学生", "你是第一个学生"], a2_zh: "你是第一个学生吗", a2_ru: "Ты первый студент?" },
  L09c: { a_zh: "我在学校学习", a_ru: "Я учусь в школе", accepts: ["我在学校学习", "我不在学校学习"], a2_zh: "我不在学校学习", a2_ru: "Я не учусь в школе" },
  L10a: { a_zh: "这很便宜", a_ru: "Это очень дёшево", accepts: ["很便宜", "这不便宜"], a2_zh: "这不便宜", a2_ru: "Это не дёшево" },
  L10c: { a_zh: "这件衣服漂亮", a_ru: "Эта одежда красивая", accepts: ["这件衣服漂亮", "这件衣服不漂亮"], a2_zh: "这件衣服不漂亮", a2_ru: "Эта одежда некрасивая" },
  L10d: { a_zh: "这些苹果大", a_ru: "Эти яблоки большие", accepts: ["这些苹果大", "这些苹果不大"], a2_zh: "这些苹果不大", a2_ru: "Эти яблоки не большие" },
  L11a: { a_zh: "我喜欢她", a_ru: "Она мне нравится", accepts: ["我喜欢她", "我不喜欢她"], a2_zh: "我不喜欢她", a2_ru: "Она мне не нравится" },
  L11b: { a_zh: "我正在学习", a_ru: "Я сейчас учусь", accepts: ["我正在学习", "我没有学习"], a2_zh: "我没有学习", a2_ru: "Я не учусь" },
  L11c: { a_zh: "我要猫", a_ru: "Мне нужна кошка", accepts: ["我要猫", "我不要猫"], a2_zh: "我不要猫", a2_ru: "Мне кошка не нужна" },
  L12a: { a_zh: "现在下雨了", a_ru: "Сейчас идёт дождь", accepts: ["现在下雨了", "现在没有下雨"], a2_zh: "现在没有下雨", a2_ru: "Сейчас не идёт дождь" },
  L12c: { a_zh: "太好吃了", a_ru: "Слишком вкусно!", accepts: ["太好吃了", "不太好吃"], a2_zh: "不太好吃", a2_ru: "Не очень вкусно" },
  L13a: { a_zh: "我可以喝水", a_ru: "Можно мне воды?", accepts: ["我可以喝水", "我可以不喝水"], a2_zh: "我可以不喝水", a2_ru: "Я могу не пить" },
  L13b: { a_zh: "喝一下茶", a_ru: "Выпей чаю", accepts: ["喝一下茶", "喝一下茶吗"], a2_zh: "别喝茶", a2_ru: "Не пей чай!" },
  L13c: { a_zh: "我给他水", a_ru: "Я даю ему воду", accepts: ["我给他水", "我不给他水"], a2_zh: "我不给他水", a2_ru: "Я не даю ему воду" },
  L14a: { a_zh: "我坐了飞机", a_ru: "Я полетела на самолёте", accepts: ["我坐了飞机", "我没有坐飞机"], a2_zh: "我没有坐飞机", a2_ru: "Я не летала на самолёте" },
  L14c: { a_zh: "我们都来了", a_ru: "Мы все пришли", accepts: ["我们都来了", "我们都没有来"], a2_zh: "我们都没有来", a2_ru: "Мы не пришли" },
  L15a: { a_zh: "我也坐车", a_ru: "Я тоже на автобусе", accepts: ["我也坐车", "我也不坐车"], a2_zh: "我也不坐车", a2_ru: "Я тоже не на автобусе" },
  L10b: { a_zh: "苹果怎么样", a_ru: "Как тебе яблоко?", accepts: ["苹果怎么样", "苹果好不好", "苹果呢"] , a2_zh: "苹果好不好", a2_ru: "Яблоко хорошее?" },

  L10e: { a_zh: "他比我高", a_ru: "Он выше меня", accepts: ["他比我高", "他比我高吗", "她比我高", "他比我快"], a2_zh: "他比我高吗", a2_ru: "Он выше меня?" },
  L10f: { a_zh: "这个最重要", a_ru: "Это самое важное", accepts: ["这个最重要", "这个最重要吗", "那个最重要", "学习最重要"], a2_zh: "这个最重要吗", a2_ru: "Это самое важное?" },
  L10g: { a_zh: "这个更好", a_ru: "Это лучше", accepts: ["这个更好", "这个更好吗", "那个更好", "这个更大"], a2_zh: "这个更好吗", a2_ru: "Это лучше?" },

  L03b: { a_zh: "我的老师", a_ru: "Мой учитель", accepts: ["我的老师", "我的同学", "我的男朋友", "我的女朋友"] },
  L04b: { a_zh: "我有家人", a_ru: "У меня есть семья", accepts: ["我有家人", "我没有家人", "我有爸爸", "我有妈妈", "我有哥哥", "我有妹妹"] , a2_zh: "北京没有家人", a2_ru: "В Пекине у меня нет родственников" },

};

function buildSelfV5(m: { id: string; title_zh: string; title_ru: string; words: W[] }, common: Set<string>, partnerKey?: string): SelfV5 {
  const partner: CastCard | undefined = partnerKey ? CAST_BY_KEY[partnerKey] : undefined;
  const roleLabel = partner ? partner.ru : "партнёр";
  // bot_zh без имени: имена каста (PROPER) проходят SELF-L4, а 我/是 могут быть вне
  // горизонта ранних уроков. Имя партнёра несёт role + bot_ru.
  const openZh = "你好！";
  const openRu = partner ? `Привет! Я ${partner.ru}.` : "Здравствуйте!";
  const allowed = new Set(common);
  for (const w of m.words) allowed.add(w[0]);
  const ov = SELF_OVERRIDES[m.id];
  const a_zh = ov?.a_zh ?? m.title_zh;
  const a_ru = ov?.a_ru ?? m.title_ru;
  const accepts = ov ? [...new Set([...ov.accepts, ...buildAccepts(a_zh, m, allowed)])].slice(0, 8) : buildAccepts(a_zh, m, allowed);
  const skeleton = skeletonOf(a_zh, m);
  const neg = negVariant(a_zh);
  const q = questionVariant(a_zh);
  const altAcc = accepts.find((x) => x !== a_zh && x !== "好" && !/[吗呢吧]$/.test(x));
  let a2 = a_zh;
  let a2ru = a_ru;
  let kind2: "neg" | "q" | "alt" = "alt";
  if (ov?.a2_zh) { a2 = ov.a2_zh; a2ru = ov.a2_ru ?? a_ru; kind2 = "alt"; }
  else if (neg && neg !== a_zh) { a2 = neg; a2ru = a_ru; kind2 = "neg"; }
  else if (q && q !== a_zh) { a2 = q; a2ru = `${a_ru}?`; kind2 = "q"; }
  else if (altAcc) { a2 = altAcc; a2ru = a_ru; kind2 = "alt"; }
  else { a2 = a_zh + "吗"; a2ru = `${a_ru}?`; kind2 = "q"; }
  const a2_ru = a2ru;
  const skeleton2 = skeletonOf(a2, m);
  const accepts2 = buildAccepts(a2, m, allowed);
  const why2 = kind2 === "neg" ? "А теперь скажи с отрицанием" : kind2 === "q" ? "Теперь задай вопрос" : "Скажи по-другому";
  // 3.3: на утверждение не отвечаем «спасибо» — хвалим
  const q1 = /[?？吗呢吧]/.test(a_zh);
  const turns: [RoleTurn, RoleTurn] = [
    {
      role: roleLabel, bot_zh: openZh, bot_ru: openRu,
      prompt_ru: `Скажи: «${a_ru}».`, skeleton, a_zh, a_ru, accepts,
      recast_zh: `${a_zh}！`, recast_ru: `А, ${a_ru}!`,
      react_zh: q1 ? "好！谢谢！" : "很好！", react_ru: q1 ? "Хорошо! Спасибо!" : "Отлично!",
    },
    {
      role: roleLabel, bot_zh: "好。", bot_ru: "Хорошо.",
      prompt_ru: `${why2}: «${a2_ru}».`, skeleton: skeleton2, a_zh: a2, a_ru: a2_ru, accepts: accepts2,
      recast_zh: `${a2}！`, recast_ru: `А, ${a2_ru}!`,
      react_zh: "很好！谢谢！", react_ru: "Отлично! Спасибо!",
    },
  ];
  return { a_zh, a_ru, skeleton, accepts, turns };
}

function genWrongs(correct: string, tokens: string[], allowed: Set<string>, otherTitles: Set<string>): string[] {
  const cands: string[] = [];
  const add = (t: string[] | null) => {
    if (!t || t.length === 0) return;
    const s = t.join("");
    if (s === correct) return;
    if (!t.every((x) => allowed.has(x))) return;
    const dm = s.match(/([\u3400-\u9fff])\1/);
    if (dm && !["妈", "爸", "谢", "哥", "弟", "姐", "妹"].includes(dm[1])) return;
    if (otherTitles.has(s)) return;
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
    for (const p of ["吗", "呢", "吧"]) if (p !== last && allowed.has(p)) add([...tokens.slice(0, -1), p]);
  }
  if (tokens.includes("有")) { const c = [...tokens]; c[c.indexOf("有")] = "没有"; add(c); }
  if (tokens.includes("没有")) { const c = [...tokens]; c[c.indexOf("没有")] = "有"; add(c); }
  if (tokens.includes("是") && allowed.has("不")) { const c = [...tokens]; c.splice(c.indexOf("是"), 0, "不"); add(c); }
  if (tokens.includes("两") && allowed.has("二")) { const c = [...tokens]; c[c.indexOf("两")] = "二"; add(c); }
  if (tokens.includes("二") && allowed.has("两")) { const c = [...tokens]; c[c.indexOf("二")] = "两"; add(c); }
  if (tokens.length >= 3) {
    add([...tokens.slice(0, -2), tokens[tokens.length - 1], tokens[tokens.length - 2]]);
    add([...tokens[0], tokens[2], tokens[1], ...tokens.slice(3)]);
  }
  if (cands.length < 3) {
    const pool = [...allowed].filter((w) => !tokens.includes(w));
    for (const w of pool) {
      if (cands.length >= 3) break;
      for (let i = tokens.length - 1; i >= 0 && cands.length < 3; i--) {
        const c = [...tokens]; c[i] = w; add(c);
      }
    }
  }
  return cands.slice(0, 3);
}

const _cache = new Map<string, LessonV5>();

export function lessonV4(microId: string): LessonV5 {
  return lessonV5(microId);
}

export function lessonV5(microId: string): LessonV5 {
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
  const otherTitles = new Set(MICRO.filter((x) => x.id !== microId).map((x) => x.title_zh));

  const lines: DialogueLine[] = data.dialogue.map((l: Line) => ({ speaker: l.s, zh: l.zh, py: autoPy(l.zh), ru: l.ru }));
  const joined = lines.map((l) => l.zh).join("");
  const anchorsWords: Record<string, string> = {};
  for (const [zh] of m.words) anchorsWords[zh] = lines.find((l) => l.zh.includes(zh))?.zh ?? "";
  const ruleLine = lines.find((l) => l.zh.includes(m.title_zh))?.zh
    ?? lines.find((l) => l.zh.includes(rule.zh))?.zh ?? joined;

  const titleTokens = tokenizeZh(m.title_zh) ?? [m.title_zh];
  const builder = { prompt_ru: `«${m.title_ru}»`, tokens: titleTokens, answer: titleTokens, g: rule.id };
  const drill = buildDrillV5(m, titleTokens, common, rule);
  const self = buildSelfV5(m, common, data.partner);

  const noticeOrder = hash(microId + "notice") % 3;
  const noticeRot = rotate([...data.notice], noticeOrder);
  const noticing: NoticingQ = {
    q_ru: "Посмотри на примеры из диалога. Какая формулировка правила верна?",
    options_ru: noticeRot as [string, string, string],
    correct_index: (3 - noticeOrder) % 3,
  };

  const siData: SiData = data.si;
  const si: SiV5 = {
    stimulus_zh: siData.stimulus_zh,
    stimulus_py: autoPy(siData.stimulus_zh),
    audio_ref: keyOfA(siData.stimulus_zh),
    options_ru: [...siData.options_ru] as [string, string, string],
    correct_index: siData.correct_index,
    target_form: siData.target_form,
    why_ru: siData.why_ru || `Форма «${siData.target_form}»: ${rule.ru}`,
  };

  let exCorrect = m.title_zh;
  const alt = lines.find((l) => l.zh !== m.title_zh && l.zh.includes(rule.zh) && tokenizeZh(l.zh, common))
    ?? lines.find((l) => l.zh !== m.title_zh && tokenizeZh(l.zh, common));
  if (alt) exCorrect = alt.zh;
  let exTokens = tokenizeZh(exCorrect, common) ?? titleTokens;
  let wrong = genWrongs(exCorrect, exTokens, common, otherTitles);
  if (wrong.length < 3) {
    exCorrect = m.title_zh; exTokens = titleTokens;
    wrong = genWrongs(exCorrect, exTokens, common, otherTitles);
  }
  const grammarEx: GrammarEx = { id: rule.id, correct: exCorrect, wrong };

  const wordAnchor = anchorsWords;
  const words: WordV5[] = m.words.map(([zh, py, ru]) => ({
    zh, py, ru, anchor: wordAnchor[zh] ?? "",
    components: [...zh].filter((c) => /[\u3400-\u9fff]/.test(c)).map((ch) => ({ ch, hint: charHint(ch), real: hasComponents(ch) })),
  }));

  const res: LessonV5 = {
    id: m.id, parent: m.parent, title_zh: m.title_zh, title_ru: m.title_ru, focus: m.focus,
    words, grammar: rule, ruleAnchor: ruleLine,
    text: {
      situation: data.situation,
      dialogue: lines,
      gist: { ...data.gist, options_ru: [...data.gist.options_ru] as [string, string, string] },
      stage1: { ...data.stage1, options: [...data.stage1.options] as [string, string, string] },
      comprehension: makeDetailComprehension(lines, microId),
      anchors: { rule: ruleLine, words: anchorsWords },
      tip_ru: data.tip_ru ?? "",
      event: data.event ?? { setup: "", twist: "", resolution: "" },
      cast: data.cast,
    },
    noticing, builder, si, drill, self, grammarEx,
    summary: m.title_ru,
  };
  _cache.set(microId, res);
  return res;
}

export const GRAMMAR_EX: Record<string, GrammarEx> = {};
for (const m of MICRO) {
  try { const v = lessonV5(m.id); GRAMMAR_EX[v.grammar.id] = v.grammarEx; } catch { /* content ещё не собран */ }
}

export const LESSON_DATA = CONTENT;
export const ESC = esc;
