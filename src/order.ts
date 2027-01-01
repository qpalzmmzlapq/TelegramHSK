// src/order.ts — канонический порядок курса (flow v7).
// Порядок = порядок MICRO (база тем 1–4 первая, затем темы 5–15 в учебном порядке).
// Цель НЕ меняет порядок — она даёт flavor (роль в ролевой) и bonus-pack.
import { MICRO } from "./data/bot/curriculum.js";

export const GOAL_LABEL: Record<string, string> = {
  travel: "Туризм", work: "Работа", study: "Учёба", self: "Для себя",
};

/** Канонический порядок всех микроуроков (не зависит от цели). */
export function lessonOrder(): string[] {
  return MICRO.map((m) => m.id);
}

/** Канонический порядок без completed и skips. */
export function canonicalOrder(completed: Set<string>, skips: Set<string> = new Set()): string[] {
  return lessonOrder().filter((id) => !completed.has(id) && !skips.has(id));
}
