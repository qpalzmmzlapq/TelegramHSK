// src/selfcheck.ts — лестница приёмки SELF (L1–L6): детерминированная, ИИ только advisory.
// L1 нормализация → точное совпадение с accepts
// L2 структурный паттерн целевой формулы (известные токены)
// L3 пиньинь → слоги → слова урока → зачёт с показом иероглифов
// L4 структура верна, но есть неизвестные токены (имя/город) → принять без штрафа
// L5 опционально ИИ (AI_SELF=1, таймаут 4с, строгий JSON), не может отменить L1–L4
// L6 без ИИ: эталон + мягкий SRS главного правила урока
import { pinyin } from "pinyin-pro";
import type { G } from "./data/bot/curriculum.js";

export interface SelfItem {
  q_ru: string; q_zh: string; a_zh: string; a_ru: string; accepts: string[];
}
export type SelfLevel = 1 | 2 | 3 | 4 | 5 | 6;
export interface SelfResult {
  accepted: boolean;
  level: SelfLevel;
  showZh?: string;
  reason: string;
  hint_ru?: string;
  ai?: "ok" | "fallback" | "off";
}

const clean = (s: string): string => s.replace(/[\s，。！？!?、,.…—–\-"«»'()（）]+/g, "").trim();
const TONE_MAP: Record<string, string> = {
  ā: "a", á: "a", ǎ: "a", à: "a", ē: "e", é: "e", ě: "e", è: "e",
  ī: "i", í: "i", ǐ: "i", ì: "i", ō: "o", ó: "o", ǒ: "o", ò: "o",
  ū: "u", ú: "u", ǔ: "u", ù: "u", ǖ: "ü", ǘ: "ü", ǚ: "ü", ǜ: "ü",
};
const stripTones = (s: string): string =>
  s.toLowerCase().normalize("NFC").split("").map((c) => TONE_MAP[c] ?? c).join("").replace(/[0-9]/g, "");

const isCJK = (s: string): boolean => /[\u3400-\u9fff]/.test(s);

const PRONOUNS = ["我们", "你们", "他们", "她们", "我", "你", "他", "她", "它"];

/** Жадная сегментация по известным словам; null — есть неизвестный фрагмент (возвращаем его). */
export function segmentKnown(s: string, known: Set<string>): { ok: true; tokens: string[] } | { ok: false; unknown: string } {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    if (!isCJK(s[i])) { i++; continue; }
    let hit = "";
    for (let len = Math.min(4, s.length - i); len >= 1; len--) {
      const w = s.slice(i, i + len);
      if (known.has(w)) { hit = w; break; }
    }
    if (!hit) {
      // неизвестный фрагмент до следующего известного слова
      let j = i;
      while (j < s.length) {
        if (known.has(s.slice(j, j + 1)) && j > i) break;
        j++;
      }
      return { ok: false, unknown: s.slice(i, j) };
    }
    out.push(hit);
    i += hit.length;
  }
  return { ok: true, tokens: out };
}

function hasNumberPhrase(s: string, known: Set<string>): boolean {
  // число + счётное + известное слово: 三个孩子, 两个孩子
  const m = s.match(/^([零一二两三四五六七八九十百千]+)(个|口|只|件|本)(.+)$/);
  if (!m) return false;
  const rest = segmentKnown(m[3], known);
  return rest.ok;
}

/** L2/L4: структурный паттерн целевой формулы. Возвращает 2 (всё известно), 4 (структура + неизвестное), или 0. */
export function structuralMatch(input: string, target: string, known: Set<string>): { level: 2 | 4; unknown?: string } | null {
  const t = clean(input);
  if (t.length < 2) return null;
  const targetClean = clean(target);
  // ведущий местоимение/подлежащее
  let rest = t;
  for (const p of PRONOUNS) if (rest.startsWith(p)) { rest = rest.slice(p.length); break; }
  const VERBS = ["没有", "喜欢不", "是不是", "不喜欢", "不是", "可以", "不能", "不会", "不要", "不想", "正在", "正在", "有", "是", "叫", "在", "要", "能", "会", "想", "喜欢", "爱", "穿", "吃", "喝", "看", "听", "说", "写", "买", "卖", "住", "开", "坐", "来", "去", "到", "工作", "学习", "上班", "休息", "下雨", "下雪", "生病", "看病", "做饭", "唱歌", "玩"];
  const verb = VERBS.find((v) => rest.startsWith(v));
  if (!verb) {
    // паттерн без глагола: 很+признак, 太+признак+了, 也+действие, 都+действие, 我+признак
    const advs = ["很", "太", "也", "都", "非常", "真", "有点儿", "一些", "这些", "那些", "哪个", "这个", "那个"];
    const adv = advs.find((v) => rest.startsWith(v));
    if (!adv) return null;
    const tail = rest.slice(adv.length).replace(/了$/, "");
    if (tail.length < 1) return null;
    const seg = segmentKnown(tail, known);
    if (seg.ok) return seg.tokens.length >= 1 ? { level: 2 } : null;
    return seg.unknown.length >= 1 ? { level: 4, unknown: seg.unknown } : null;
  }
  let tail = rest.slice(verb.length).replace(/[吗呢吧]$/, "");
  // конструкция 喜欢不喜欢
  if (verb === "喜欢不" && tail.startsWith("喜欢")) tail = tail.slice(2);
  // 有/没有 + X
  if (tail.length < 1) return null;
  if (hasNumberPhrase(tail, known)) return { level: 2 };
  const seg = segmentKnown(tail, known);
  if (seg.ok) {
    if (seg.tokens.length === 0) return null;
    return { level: 2 };
  }
  // L4: структура верна (местоимение/глагол есть), но токен неизвестен — имя/город ученика
  if (seg.unknown.length >= 1) return { level: 4, unknown: seg.unknown };
  if (targetClean.includes(verb)) return { level: 4, unknown: tail };
  return null;
}

/** Варианты пиньиня слова (полифония по каждому иероглифу). */
function wordPinyins(w: string): string[] {
  const chars = [...w].filter(isCJK);
  if (chars.length === 0) return [];
  const readings = chars.map((ch) => {
    const arr = pinyin(ch, { multiple: true, toneType: "none", type: "array", nonZh: "removed" }) as unknown as string[];
    return [...new Set(arr.map((x) => stripTones(x)).filter(Boolean))];
  });
  let out = [""];
  for (const rs of readings) {
    const next: string[] = [];
    for (const o of out) for (const r of rs) next.push(o + r);
    out = next.slice(0, 8);
  }
  return [...new Set(out)];
}

/** L3: пиньинь → кандидаты иероглифических фраз. */
export function pinyinToZhCandidates(input: string, known: Set<string>, limit = 32): string[] {
  if (isCJK(input)) return [];
  const raw = stripTones(input).replace(/[^a-zü]+/g, " ").trim();
  if (!raw) return [];
  const syllables = raw.split(/\s+/).filter(Boolean);
  const map = new Map<string, string[]>();
  for (const w of known) {
    for (const py of wordPinyins(w)) {
      const arr = map.get(py) ?? [];
      if (!arr.includes(w)) arr.push(w);
      map.set(py, arr);
    }
  }
  const out: string[] = [];
  const dfs = (i: number, acc: string) => {
    if (out.length >= limit) return;
    if (i >= syllables.length) { if (acc) out.push(acc); return; }
    for (let len = Math.min(4, syllables.length - i); len >= 1; len--) {
      const chunk = syllables.slice(i, i + len).join("");
      const ws = map.get(chunk);
      if (!ws) continue;
      for (const w of ws) dfs(i + len, acc + w);
    }
  };
  dfs(0, "");
  return [...new Set(out)];
}

export function pinyinToZh(input: string, known: Set<string>): string | null {
  return pinyinToZhCandidates(input, known, 1)[0] ?? null;
}

export function basicSelfCheck(input: string, self: SelfItem, known: Set<string>): SelfResult {
  const norm = clean(input);
  if (!norm) return { accepted: false, level: 6, reason: "empty" };
  // L1: точное совпадение с любым accepts (нормализация)
  const accepts = [self.a_zh, ...self.accepts].map(clean);
  if (accepts.some((a) => a === norm)) {
    return { accepted: true, level: 1, showZh: self.a_zh, reason: "exact" };
  }
  // L2/L4: структурный паттерн
  const sm = structuralMatch(norm, self.a_zh, known);
  if (sm?.level === 2) return { accepted: true, level: 2, showZh: norm, reason: "pattern" };
  if (sm?.level === 4) return { accepted: true, level: 4, showZh: self.a_zh, reason: `pattern+unknown(${sm.unknown ?? ""})` };
  // L3: пиньинь
  if (!isCJK(input)) {
    for (const zh of pinyinToZhCandidates(input, known)) {
      const nzh = clean(zh);
      if (accepts.some((a) => a === nzh)) return { accepted: true, level: 3, showZh: zh, reason: "pinyin-exact" };
      const sm3 = structuralMatch(nzh, self.a_zh, known);
      if (sm3?.level === 2) return { accepted: true, level: 3, showZh: zh, reason: "pinyin-pattern" };
    }
  }
  return { accepted: false, level: 6, reason: "no-match" };
}

export interface AiSelfOpts {
  enabled: boolean;
  credentials?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const SYSTEM_AI = `Ты проверяешь ответ новичка HSK 1 по целевой формуле урока.
Отвечай СТРОГО одним JSON без markdown: {"ok":boolean,"hint_ru":"..."}.
ok=true только если ответ соответствует формуле (имена собственные и города разрешены).
hint_ru — одна строка подсказки по-русски, не длиннее 120 символов.`;

async function aiVerdict(input: string, self: SelfItem, rule: G, opts: AiSelfOpts): Promise<{ ok: boolean; hint_ru: string } | null> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const credentials = opts.credentials ?? process.env.GIGACHAT_CREDENTIALS ?? "";
  if (!opts.enabled || !credentials) return null;
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 4000);
  try {
    const authKey = credentials.includes(":") ? Buffer.from(credentials).toString("base64") : credentials;
    const oauth = await fetchImpl("https://ngw.devices.sberbank.ru:9443/api/v2/oauth", {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        Authorization: `Basic ${authKey}`,
        RqUID: crypto.randomUUID(),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: `scope=${encodeURIComponent(process.env.GIGACHAT_SCOPE ?? "GIGACHAT_API_PERS")}`,
    });
    if (!oauth.ok) return null;
    const tok = (await oauth.json()) as { access_token?: string };
    if (!tok.access_token) return null;
    const url = (process.env.GIGACHAT_API_URL || "https://api.giga.chat/v1") + "/chat/completions";
    const res = await fetchImpl(url, {
      method: "POST",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${tok.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GIGACHAT_MODEL || "GigaChat",
        temperature: 0.1,
        messages: [
          { role: "system", content: SYSTEM_AI },
          { role: "user", content: JSON.stringify({ formula: rule.formula, target: self.a_zh, question: self.q_ru, answer: input }) },
        ],
      }),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = j.choices?.[0]?.message?.content ?? "";
    const m = content.match(/\{[\s\S]*\}/);
    if (!m) return null;
    const parsed = JSON.parse(m[0]) as { ok?: unknown; hint_ru?: unknown };
    if (typeof parsed.ok !== "boolean" || typeof parsed.hint_ru !== "string") return null;
    return { ok: parsed.ok, hint_ru: parsed.hint_ru.slice(0, 120) };
  } catch {
    return null;
  } finally {
    clearTimeout(to);
  }
}

/** Полная лестница L1–L6 (ИИ вызывается только если L1–L4 не приняли и включён флаг). */
export async function checkSelf(
  input: string, self: SelfItem, rule: G, known: Set<string>, aiOpts: AiSelfOpts = { enabled: false }
): Promise<SelfResult> {
  const basic = basicSelfCheck(input, self, known);
  if (basic.accepted) return { ...basic, ai: aiOpts.enabled ? "off" : "off" };
  if (!aiOpts.enabled) return basic;
  const v = await aiVerdict(input, self, rule, aiOpts);
  if (!v) return { ...basic, ai: "fallback", hint_ru: "Не смогла разобрать ответ — покажу эталон." };
  if (v.ok) return { accepted: true, level: 5, showZh: self.a_zh, reason: "ai", hint_ru: v.hint_ru, ai: "ok" };
  return { ...basic, ai: "ok", hint_ru: v.hint_ru };
}
