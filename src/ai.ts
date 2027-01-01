// src/ai.ts — единый клиент GigaChat: таймауты (20с онбординг / 4с урок), 1 retry,
// ai_cache (hash промпта → ответ), schema-валидация, fallback-событие ai_fallback.
import { createHash } from "node:crypto";
import { db, logEvent, nowIso } from "./db.js";

if (process.env.GIGACHAT_INSECURE_TLS === "1") {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

const OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth";
const API_URL = process.env.GIGACHAT_API_URL || "https://api.giga.chat/v1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let tokenCache: { token: string; expiresAt: number } | null = null;

function authKey(): string {
  const raw = process.env.GIGACHAT_CREDENTIALS ?? "";
  return raw.includes(":") ? Buffer.from(raw).toString("base64") : raw;
}
export function aiConfigured(): boolean {
  return !!process.env.GIGACHAT_CREDENTIALS;
}

async function getToken(force: boolean, timeoutMs: number, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  if (!force && tokenCache && Date.now() < tokenCache.expiresAt - 60_000) return tokenCache.token;
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), Math.min(timeoutMs, 20_000));
  try {
    const res = await fetchImpl(OAUTH_URL, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        Authorization: `Basic ${authKey()}`,
        RqUID: crypto.randomUUID(),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: `scope=${encodeURIComponent(process.env.GIGACHAT_SCOPE ?? "GIGACHAT_API_PERS")}`,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.warn(`[ai] oauth ${res.status}: ${body.slice(0, 240)}`);
      return null;
    }
    const j = (await res.json()) as { access_token?: string; expires_at?: number };
    if (!j.access_token) return null;
    tokenCache = { token: j.access_token, expiresAt: j.expires_at ?? Date.now() + 25 * 60_000 };
    return j.access_token;
  } catch (e) {
    console.warn(`[ai] oauth error: ${(e as Error).message}`);
    return null;
  } finally {
    clearTimeout(to);
  }
}

export interface AiMessage { role: "system" | "user" | "assistant"; content: string }
export interface AiOpts {
  timeoutMs?: number;
  retry?: number;
  temperature?: number;
  maxTokens?: number;
  cache?: boolean;
  tgId?: number;
  fetchImpl?: typeof fetch;
}

export interface AiResult {
  text: string | null;
  cached: boolean;
  error?: string;
}

function cacheKey(messages: AiMessage[], temperature: number, maxTokens: number): string {
  return createHash("sha1").update(JSON.stringify({
    model: process.env.GIGACHAT_MODEL ?? "GigaChat",
    temperature, maxTokens, messages,
  })).digest("hex");
}

/** Один вызов чата GigaChat с таймаутом/retry/кэшем. Возвращает null-текст при любой ошибке. */
export async function aiChat(messages: AiMessage[], opts: AiOpts = {}): Promise<AiResult> {
  const timeoutMs = opts.timeoutMs ?? 20_000;
  const retries = opts.retry ?? 1;
  const temperature = opts.temperature ?? 0.2;
  const maxTokens = opts.maxTokens ?? 1200;
  const useCache = opts.cache !== false;
  const key = cacheKey(messages, temperature, maxTokens);
  if (useCache) {
    const row = db.prepare("SELECT response FROM ai_cache WHERE key = ?").get(key) as { response?: string } | undefined;
    if (row?.response) return { text: row.response, cached: true };
  }
  if (!aiConfigured()) {
    if (opts.tgId) logEvent(opts.tgId, "ai_fallback");
    return { text: null, cached: false, error: "no-credentials" };
  }
  const fetchImpl = opts.fetchImpl ?? fetch;
  let lastErr = "unknown";
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const token = await getToken(attempt > 0, timeoutMs, fetchImpl);
      if (!token) { lastErr = "oauth"; continue; }
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), timeoutMs);
      let res: Response;
      try {
        res = await fetchImpl(`${API_URL}/chat/completions`, {
          method: "POST",
          signal: ctrl.signal,
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            model: process.env.GIGACHAT_MODEL ?? "GigaChat",
            messages,
            temperature,
            max_tokens: maxTokens,
            stream: false,
          }),
        });
      } finally {
        clearTimeout(to);
      }
      if (res.status === 401) { tokenCache = null; lastErr = "401"; console.warn("[ai] chat 401 (token rejected)"); continue; }
      if (!res.ok) {
        lastErr = `http-${res.status}`;
        const body = await res.text().catch(() => "");
        console.warn(`[ai] chat ${res.status} model=${process.env.GIGACHAT_MODEL ?? "GigaChat"}: ${body.slice(0, 240)}`);
        if (res.status >= 500 && attempt < retries) { await sleep(800); continue; }
        break;
      }
      const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = j?.choices?.[0]?.message?.content ?? null;
      if (text) {
        if (useCache) {
          db.prepare("INSERT OR REPLACE INTO ai_cache (key, prompt_hash, response, created_at) VALUES (?, ?, ?, ?)")
            .run(key, key, text, nowIso());
        }
        return { text, cached: false };
      }
      lastErr = "empty";
    } catch (e) {
      lastErr = (e as Error).name === "AbortError" ? "timeout" : (e as Error).message;
      console.warn(`[ai] chat error: ${lastErr}`);
    }
  }
  if (opts.tgId) logEvent(opts.tgId, "ai_fallback");
  console.warn(`[ai] fallback: ${lastErr}`);
  return { text: null, cached: false, error: lastErr };
}

export function extractJson(text: string | null): unknown | null {
  if (!text) return null;
  const clean = text.trim();
  try { return JSON.parse(clean); } catch { /* next */ }
  const fence = clean.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch { /* next */ } }
  const start = clean.search(/[{[]/);
  if (start < 0) return null;
  const open = clean[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < clean.length; i++) {
    const ch = clean[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === open) depth++;
    else if (ch === close) { depth--; if (depth === 0) { try { return JSON.parse(clean.slice(start, i + 1)); } catch { return null; } } }
  }
  return null;
}

/** Запрос со строгой JSON-валидацией кодом; невалидно/ошибка → null (и событие ai_fallback). */
export async function aiJson<T>(
  messages: AiMessage[],
  validate: (v: unknown) => T | null,
  opts: AiOpts = {}
): Promise<{ value: T | null; cached: boolean; error?: string }> {
  let lastErr = "invalid-json";
  let cached = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await aiChat(messages, attempt === 0 ? opts : { ...opts, cache: false, retry: 0 });
    cached = attempt === 0 ? res.cached : false;
    if (!res.text) { lastErr = res.error ?? "empty"; continue; }
    const parsed = extractJson(res.text);
    const val = parsed == null ? null : validate(parsed);
    if (val != null) return { value: val, cached };
    lastErr = "invalid-json";
  }
  if (opts.tgId) logEvent(opts.tgId, "ai_fallback");
  return { value: null, cached, error: lastErr };
}
