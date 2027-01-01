// src/audio.ts — отправка аудио: audio_cache → file_id → локальный файл → текстовый fallback.
// Никаких сетевых TTS в рантайме: только предгенерированные файлы assets/audio.
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Context, InputFile, InlineKeyboard } from "grammy";
import { db, nowIso } from "./db.js";

const here = dirname(fileURLToPath(import.meta.url));
export const AUDIO_DIR = process.env.AUDIO_DIR || join(here, "..", "assets", "audio");

export type Voice = "A" | "B";

const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");
// Ключ = sha1(voice + "\0" + text): голоса A и B всегда имеют разные файлы.
export const keyOfVoice = (text: string, voice: Voice): string => sha1(voice + "\u0000" + text);
export const keyOf = (text: string): string => keyOfVoice(text, "A");
export const keyOfDialogue = (microId: string, goal: string): string => sha1(`DLG\u0000${microId}\u0000${goal}`);
const pathForKey = (key: string): string => join(AUDIO_DIR, key + ".mp3");
export const audioPath = (text: string): string => pathForKey(keyOf(text));

export function hasAudio(key: string): boolean {
  try {
    const p = pathForKey(key);
    return existsSync(p) && statSync(p).size > 512;
  } catch {
    return false;
  }
}

function cachedFileId(key: string): string | undefined {
  const row = db.prepare("SELECT file_id FROM audio_cache WHERE key = ?").get(key) as { file_id: string } | undefined;
  return row?.file_id;
}

export interface SendAudioOpts {
  fallbackText?: string;
  caption?: string;
  voice?: Voice;
  key?: string;
  replyMarkup?: InlineKeyboard;
}
export interface SendAudioResult {
  ok: boolean;
  msg?: { message_id: number; chat: { id: number } };
}

/**
 * Отправить аудио по ключу (голос/текст/диалог). 1) audio_cache → file_id;
 * 2) локальный файл assets/audio/<key>.mp3; 3) текстовый fallback (без сети).
 */
export async function sendAudio(ctx: Context, text: string, opts: SendAudioOpts = {}): Promise<SendAudioResult> {
  const key = opts.key ?? (opts.voice === "B" ? keyOfVoice(text, "B") : keyOf(text));
  const { fallbackText, caption, replyMarkup } = opts;
  const extra = (c?: string) => {
    const o: Record<string, unknown> = {};
    if (c) { o.caption = c; o.parse_mode = "HTML"; }
    if (replyMarkup) o.reply_markup = replyMarkup;
    return Object.keys(o).length ? o : undefined;
  };
  try {
    const fid = cachedFileId(key);
    if (fid) {
      const res = await ctx.replyWithAudio(fid, extra(caption) as never);
      return { ok: true, msg: res };
    }
    const p = pathForKey(key);
    if (existsSync(p) && statSync(p).size > 512) {
      const res = await ctx.replyWithAudio(new InputFile(p), extra(caption) as never);
      const fileId = res.audio?.file_id;
      if (fileId) {
        db.prepare("INSERT OR REPLACE INTO audio_cache (key, file_id, created_at) VALUES (?, ?, ?)")
          .run(key, fileId, nowIso());
      }
      return { ok: true, msg: res };
    }
    console.warn(`audio: missing local file for key ${key} (${text.slice(0, 20)})`);
  } catch (e) {
    console.warn("audio: send failed:", (e as Error).message);
  }
  if (fallbackText) {
    const res = await ctx.reply(fallbackText, { parse_mode: "HTML", reply_markup: replyMarkup as never }).catch(() => undefined);
    return { ok: false, msg: res };
  }
  return { ok: false };
}
