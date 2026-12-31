// src/ui.ts — HTML-экранирование, inline-клавиатуры, карточки, детерминированные утилиты
import { InlineKeyboard } from "grammy";

/** Экранирование пользовательского ввода для parse_mode HTML. */
export function esc(s: string): string {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** FNV-1a 32-bit (как в copy.ts). */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function rotate<T>(arr: T[], k: number): T[] {
  if (arr.length === 0) return arr;
  const n = ((k % arr.length) + arr.length) % arr.length;
  return [...arr.slice(n), ...arr.slice(0, n)];
}

/** Детерминированная выборка n элементов (LCG от seed), без повторов. */
export function pickN<T>(arr: T[], n: number, seed: string): T[] {
  const a = [...arr];
  let h = hash(seed) || 1;
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h, 1664525) + 1013904223;
    const j = (h >>> 0) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.min(n, a.length));
}

// ---------- карточки ----------

export function wordCard(w: { zh: string; py: string; ru: string }): string {
  return `<b>${w.zh}</b>  <code>${w.py}</code>\n${w.ru}`;
}

export function grammarCard(g: { zh: string; ru: string; formula: string }): string {
  return `<b>${g.zh}</b> — ${g.ru}\n<code>${g.formula}</code>`;
}

export function lessonHeader(m: { title_zh: string; title_ru: string; focus: string }): string {
  return `📖 <b>${m.title_zh}</b> — ${m.title_ru}\n<i>${m.focus}</i>`;
}

// ---------- inline-клавиатуры ----------

/** Варианты ответа: 1 кнопка в ряд, callback cb(i). */
export function optionsIkb(options: string[], cb: (i: number) => string): InlineKeyboard {
  const k = new InlineKeyboard();
  options.forEach((o, i) => k.text(o, cb(i)).row());
  return k;
}

export function nextIkb(label: string, cb = "n:next"): InlineKeyboard {
  return new InlineKeyboard().text(label, cb);
}

export function goalIkb(): InlineKeyboard {
  const k = new InlineKeyboard();
  k.text("✈️ Туризм", "g:travel").text("💼 Работа", "g:work").row();
  k.text("📚 Учёба", "g:study").text("🌱 Для себя", "g:self").row();
  return k;
}

export function levelIkb(): InlineKeyboard {
  return new InlineKeyboard().text("🐣 С нуля", "l:zero").text("💪 Уже знаю базу", "l:base");
}

export function toneIkb(): InlineKeyboard {
  const labels = ["1-й тон (mā)", "2-й тон (má)", "3-й тон (mǎ)", "4-й тон (mà)"];
  return new InlineKeyboard().text(labels[0], "t:0").text(labels[1], "t:1").row()
    .text(labels[2], "t:2").text(labels[3], "t:3").row();
}

export const toneNames = ["1", "2", "3", "4"];
