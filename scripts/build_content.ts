// scripts/build_content.ts — собирает src/data/bot/lessons_content.ts из src/data/bot/goals/*.json
// Схема v7: один канонический диалог на урок (без вариантов целей) + stage1 (аудио-подсчёт).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MICRO } from "../src/data/bot/curriculum.js";

const dir = "src/data/bot/goals";
const all: Record<string, unknown> = {};
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
  const j = JSON.parse(readFileSync(join(dir, f), "utf8")) as Record<string, unknown>;
  for (const [id, v] of Object.entries(j)) {
    if (all[id]) throw new Error(`duplicate lesson ${id} in ${f}`);
    all[id] = v;
  }
}
const missing = MICRO.map((m) => m.id).filter((id) => !all[id]);
if (missing.length) { console.error("MISSING CONTENT:", missing.join(", ")); process.exit(1); }

const header = `// src/data/bot/lessons_content.ts — АВТОГЕНЕРАЦИЯ из src/data/bot/goals/*.json (scripts/build_content.ts).
// v7: один канонический диалог на урок; цель — только flavor (роль/фрейм) и bonus-pack.
export interface Line { s: "А" | "Б"; zh: string; ru: string; }
export interface GistData { q_ru: string; options_ru: [string, string, string]; correct_index: number; }
export interface Stage1Data { word: string; q_ru: string; options: [string, string, string]; correct_index: number; }
export interface SiData { stimulus_zh: string; options_ru: [string, string, string]; correct_index: number; target_form: string; why_ru: string; }
export interface EventData { setup: string; twist: string; resolution: string; }
export interface LessonData {
  situation: string;
  dialogue: Line[];
  gist: GistData;
  stage1: Stage1Data;
  si: SiData;
  notice: [string, string, string];
  // --- flow v8 (Блок 2): каст-событийные диалоги (опциональны на время миграции) ---
  /** Каст-персонажи для А и Б (ключи cast.ts). Без поля — generic-диалог. */
  cast?: [string, string];
  /** SELF-партнёр = каст-персонаж (ключ cast.ts). Пусто — generic «партнёр». */
  partner?: string;
  /** Событийная дуга диалога (RU): завязка → твист/информационный разрыв → развязка. */
  event?: EventData;
  /** «💡 Совет Вики» — прагматико-культурная заметка после текста (text-only). */
  tip_ru?: string;
  /** Блок 4: промпты drill (2–3), объяснение ≤3 предложений, SI-аудио. */
  drill_prompts?: string[];
  ex_ru?: string;
}

export const CONTENT: Record<string, LessonData> = `;
const body = JSON.stringify(all, null, 1);
const footer = `;

export const TONE_PY: string[] = ["mā", "má", "mǎ", "mà"];
export const TONE_ZH: string[] = ["妈", "麻", "马", "骂"];
export const PLACEMENT_SKIP: string[] = [];
`;
writeFileSync("src/data/bot/lessons_content.ts", header + body + footer);
console.log(`lessons_content.ts: уроков ${Object.keys(all).length}`);
