// src/gigachat.ts  (СОЗДАТЬ/ЗАМЕНИТЬ — исправлен базовый URL на api.giga.chat/v1)
import crypto from "node:crypto";

if (process.env.GIGACHAT_INSECURE_TLS === "1") {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // сертификат Сбера (MVP)
}

const OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth";
const API_URL = process.env.GIGACHAT_API_URL || "https://api.giga.chat/v1";

function authKey(): string {
  const raw = process.env.GIGACHAT_CREDENTIALS ?? "";
  return raw.includes(":") ? Buffer.from(raw).toString("base64") : raw;
}

let tokenCache: { token: string; expiresAt: number } | null = null;

async function getToken(force = false): Promise<string> {
  if (!force && tokenCache && Date.now() < tokenCache.expiresAt - 60_000) return tokenCache.token;
  const res = await fetch(OAUTH_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${authKey()}`,
      RqUID: crypto.randomUUID(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: `scope=${encodeURIComponent(process.env.GIGACHAT_SCOPE ?? "GIGACHAT_API_PERS")}`,
  });
  if (!res.ok) throw new Error(`GigaChat OAuth ${res.status}`);
  const j = (await res.json()) as { access_token: string; expires_at: number };
  tokenCache = { token: j.access_token, expiresAt: j.expires_at };
  return j.access_token;
}

export interface Allowed {
  words: { id: string; zh: string; py: string; ru: string }[];
  grammar: { id: string; zh: string; formula: string }[];
}
export interface HomeworkResult {
  comment: string;
  corrected_zh: string;
  corrected_py: string;
  error_word_ids: string[];
  error_grammar_ids: string[];
  severity: "none" | "minor" | "critical";
  score: number;
}

export const CHECK_HOMEWORK_FUNCTION = {
  name: "check_homework",
  description: "Проверка свободного перевода RU->ZH новичком HSK 1. Стиль Вики только в comment.",
  parameters: {
    type: "object",
    properties: {
      comment: { type: "string", description: "2-3 предложения по-русски, дружелюбно, от лица Вики" },
      corrected_zh: { type: "string" },
      corrected_py: { type: "string" },
      error_word_ids: { type: "array", items: { type: "string" } },
      error_grammar_ids: { type: "array", items: { type: "string" } },
      severity: { type: "string", enum: ["none", "minor", "critical"] },
      score: { type: "number", description: "0..1" },
    },
    required: ["comment", "corrected_zh", "corrected_py", "error_word_ids", "error_grammar_ids", "severity", "score"],
  },
};

export const VIKA_SYSTEM = `Ты — Вика, ИИ-наставник по китайскому для новичка HSK 1 (3.0). Проверяешь свободный перевод RU→ZH.
РАЗРЕШЕНО использовать ТОЛЬКО слова/конструкции из JSON allowed (текущий+пройденные уроки). ЗАПРЕЩЕНО придумывать новые иероглифы/слова/конструкции.
Пиньинь без тонов ВАЛИДЕН; не придираться к тонам. Омофоны различай по смыслу урока.
Оценка: critical (порядок слов, пропущенный глагол, неверное счётное, потерянная частица 了/的, неверное время) score −0.2..0.3; minor (омофон 他/她/它, опечатка пиньиня, только пиньинь) −0.05..0.1; только верный пиньинь → score>=0.8.
Не будь строгой: новичок. Хвали и укажи 1–2 главных ошибки, не 5 мелких.
Верни СТРОГО через function_call check_homework. Стиль Вики — ТОЛЬКО в comment. Никакого markdown/эмодзи/болтовни вне comment. Структура JSON не зависит от стиля.
Примеры comment: «Точно! 我叫Аня — идеально. Двигаемся дальше.» / «Почти. Ты написал 它 (оно), а тут 她 (она). На HSK 1 это нормально — я запомнила и вернусь через пару дней.»`;

function extractJson(text: string): any | null {
  if (!text) return null;
  try { return JSON.parse(text); } catch {}
  const md = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (md) { try { return JSON.parse(md[1]); } catch {} }
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") { depth--; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; } } }
  }
  return null;
}

interface Msg { role: "system" | "user" | "assistant"; content: string; }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function complete(messages: Msg[], useFunctions: boolean, attempt = 0): Promise<any> {
  const token = await getToken(attempt > 0);
  const body: any = {
    model: process.env.GIGACHAT_MODEL ?? "GigaChat",
    messages,
    temperature: 0.2,
    max_tokens: 700,
    stream: false,
  };
  if (useFunctions) {
    body.functions = [CHECK_HOMEWORK_FUNCTION];
    body.function_call = { name: "check_homework" };
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch (e) {
    if (attempt < 2) { await sleep(attempt === 0 ? 1000 : 3000); return complete(messages, useFunctions, attempt + 1); }
    throw e;
  }
  if (res.status === 401 && attempt < 2) { tokenCache = null; return complete(messages, useFunctions, attempt + 1); }
  if (!res.ok) {
    if (attempt < 2 && res.status >= 500) { await sleep(attempt === 0 ? 1000 : 3000); return complete(messages, useFunctions, attempt + 1); }
    throw new Error(`GigaChat ${res.status}`);
  }
  const j = (await res.json()) as any;
  return j?.choices?.[0]?.message ?? {};
}

const cache = new Map<string, { at: number; val: HomeworkResult }>();
const TTL = 24 * 3600 * 1000;

export async function checkHomework(task_ru: string[], student_answer: string, allowed: Allowed): Promise<HomeworkResult> {
  const key = crypto.createHash("sha1").update(JSON.stringify([task_ru, student_answer])).digest("hex");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.val;

  const message = await complete(
    [
      { role: "system", content: VIKA_SYSTEM },
      { role: "user", content: JSON.stringify({ task_ru, student_answer, allowed }) },
    ],
    true
  );

  let raw: any = null;
  const fc = message?.function_call;
  if (fc?.arguments) raw = typeof fc.arguments === "string" ? extractJson(fc.arguments) : fc.arguments;
  if (!raw) raw = extractJson(message?.content ?? "");
  if (!raw) throw new Error("unparsed");

  const wordIds = new Set(allowed.words.map((w) => w.id));
  const gramIds = new Set(allowed.grammar.map((g) => g.id));
  const val: HomeworkResult = {
    comment: String(raw.comment ?? ""),
    corrected_zh: String(raw.corrected_zh ?? ""),
    corrected_py: String(raw.corrected_py ?? ""),
    error_word_ids: (Array.isArray(raw.error_word_ids) ? raw.error_word_ids : []).filter((x: string) => wordIds.has(x)),
    error_grammar_ids: (Array.isArray(raw.error_grammar_ids) ? raw.error_grammar_ids : []).filter((x: string) => gramIds.has(x)),
    severity: ["none", "minor", "critical"].includes(raw.severity) ? raw.severity : "none",
    score: Math.max(0, Math.min(1, Number(raw.score ?? 0))),
  };
  cache.set(key, { at: Date.now(), val });
  return val;
}