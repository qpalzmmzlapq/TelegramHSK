// src/homework.ts  (СОЗДАТЬ/ЗАМЕНИТЬ)
import { allowedUpTo } from "./data/bot/curriculum.js";
import { checkHomework, type HomeworkResult } from "./gigachat.js";

const FREE_LIMIT = 3;
const usage = new Map<string, { date: string; count: number }>();
const today = () => new Date().toISOString().slice(0, 10);

export function canCheck(userId: string, isPro: boolean): boolean {
  if (isPro) return true;
  const u = usage.get(userId);
  if (!u || u.date !== today()) return true;
  return u.count < FREE_LIMIT;
}
function consume(userId: string, isPro: boolean) {
  if (isPro) return;
  const u = usage.get(userId);
  if (!u || u.date !== today()) usage.set(userId, { date: today(), count: 1 });
  else u.count++;
}

export type ErrorSink = (ids: { words: string[]; grammar: string[] }) => void;

export async function runHomework(
  userId: string, isPro: boolean, microId: string,
  task_ru: string[], student_answer: string, sink?: ErrorSink
): Promise<{ ok: true; result: HomeworkResult } | { ok: false; reason: "limit" | "unparsed" | "error" }> {
  if (!canCheck(userId, isPro)) return { ok: false, reason: "limit" };
  const allowed = allowedUpTo(microId);
  try {
    const result = await checkHomework(task_ru, student_answer, allowed);
    consume(userId, isPro);
    sink?.({ words: result.error_word_ids, grammar: result.error_grammar_ids });
    return { ok: true, result };
  } catch (e) {
    return { ok: false, reason: (e as Error).message === "unparsed" ? "unparsed" : "error" };
  }
}