// src/audio.ts — отправка аудио: audio_cache → file_id → локальный файл → текстовый fallback
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Context, InputFile } from "grammy";
import { db, nowIso } from "./db.js";

const here = dirname(fileURLToPath(import.meta.url));
export const AUDIO_DIR = process.env.AUDIO_DIR || join(here, "..", "assets", "audio");

/** Голос спикера: A — google (женский), B — youdao (другой женский). Разные, чтобы диалог не звучал монотонно. */
export type Voice = "A" | "B";

export const keyOf = (text: string): string => createHash("sha1").update(text).digest("hex");
export const keyOfVoice = (text: string, voice: Voice): string => createHash("sha1").update(voice + "\u0000" + text).digest("hex");
const pathForKey = (key: string): string => join(AUDIO_DIR, key + ".mp3");
export const audioPath = (text: string): string => pathForKey(keyOf(text));

export function hasAudio(text: string): boolean {
  try {
    const p = audioPath(text);
    return existsSync(p) && statSync(p).size > 512;
  } catch {
    return false;
  }
}

function cachedFileId(key: string): string | undefined {
  const row = db.prepare("SELECT file_id FROM audio_cache WHERE key = ?").get(key) as { file_id: string } | undefined;
  return row?.file_id;
}

export interface SendAudioOpts { fallbackText?: string; caption?: string; voice?: Voice; }

/**
 * Отправить аудио для текста (voice — голос спикера; без voice — нейтральный, google).
 * 1) audio_cache: key → file_id; 2) локальный assets/audio/<sha1>.mp3 → InputFile → сохранить file_id;
 * 3) иначе текстовый fallback. Урок никогда не рвётся. Возвращает сообщение (для удаления при переходе).
 */
export async function sendAudio(ctx: Context, text: string, opts: SendAudioOpts = {}): Promise<{ message_id: number; chat: { id: number } } | undefined> {
  const key = opts.voice === "B" ? keyOfVoice(text, "B") : keyOf(text);
  const { fallbackText, caption } = opts;
  try {
    const fid = cachedFileId(key);
    if (fid) {
      return await ctx.replyWithAudio(fid, caption ? { caption, parse_mode: "HTML" } : undefined);
    }
    const p = pathForKey(key);
    if (existsSync(p) && statSync(p).size > 512) {
      const res = await ctx.replyWithAudio(new InputFile(p), caption ? { caption, parse_mode: "HTML" } : undefined);
      const fileId = res.audio?.file_id;
      if (fileId) {
        db.prepare("INSERT OR REPLACE INTO audio_cache (key, file_id, created_at) VALUES (?, ?, ?)")
          .run(key, fileId, nowIso());
      }
      return res;
    }
  } catch {
    // сеть/Telegram недоступны — падаем в fallback
  }
  if (fallbackText) return await ctx.reply(fallbackText, { parse_mode: "HTML" });
  return undefined;
}
