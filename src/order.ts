// src/order.ts — порядок тем по целям и порядок микроуроков.
import { MICRO } from "./data/bot/curriculum.js";

export const GOAL_ORDER: Record<string, number[]> = {
  travel: [7, 8, 9, 10, 12, 13, 14, 15, 6, 5, 11],
  work: [6, 7, 8, 9, 11, 5, 10, 12, 13, 14, 15],
  study: [5, 6, 7, 8, 9, 11, 10, 12, 13, 14, 15],
  self: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
};
export const GOAL_LABEL: Record<string, string> = {
  travel: "Туризм", work: "Работа", study: "Учёба", self: "Для себя",
};

export function lessonOrder(goal: string): string[] {
  const rest = GOAL_ORDER[goal] ?? GOAL_ORDER.self;
  const parents = [1, 2, 3, 4, ...rest];
  return parents.flatMap((p) => MICRO.filter((m) => m.parent === p).map((m) => m.id));
}
