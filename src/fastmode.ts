// src/fastmode.ts — flow v8, Блок 3: fast-режим урока и fast-fail → full.
// Режим урока берётся из плана (plan.modes[microId]). Placement НЕ режет темы:
// proven-уроки получают mode="fast" (проходятся за ~3 мин), остальные — "full".
// Fast-fail (ошибка на SI или DRILL в fast-уроке): mode="full", completed снят,
// урок переделывается полным. Слова fast-урока → SRS source="assumed"
// (due +24ч, проверка с 2-го урока через WARMUP; assumed-ошибка → uncomplete).
import { db, logEvent } from "./db.js";
import { uncompleteMicro } from "./fsm.js";
import { getPlan, setPlan, type LessonMode, type PlanData } from "./onboarding.js";
import { seedAssumed } from "./srs.js";
import { microById } from "./data/bot/curriculum.js";

/** Режим урока из плана: "fast" только если plan.modes[microId] === "fast". */
export function modeOf(tgId: number, microId: string): LessonMode {
  return getPlan(tgId)?.modes[microId] === "fast" ? "fast" : "full";
}

/** Установить режим урока в плане (persist). */
export function setMode(tgId: number, microId: string, mode: LessonMode): void {
  if (!microById(microId)) return;
  const plan: PlanData | null = getPlan(tgId);
  if (!plan) return;
  if (plan.modes[microId] === mode) return;
  plan.modes[microId] = mode;
  setPlan(tgId, plan);
  logEvent(tgId, `mode_set_${mode}:${microId}`);
}

/**
 * Fast-fail: ошибка на SI/DRILL в fast-уроке → mode="full", completed снят
 * (если есть), план пересобран и сохранён. Урок затем переделывается полным.
 */
export function fastFail(tgId: number, microId: string): void {
  setMode(tgId, microId, "full");
  uncompleteMicro(tgId, microId);
  logEvent(tgId, `fast_fail:${microId}`);
}

/**
 * Fast-урок завершён: слова+правила урока → SRS source="assumed" (due +24ч).
 * Проверка — с 2-го урока (WARMUP P1, гейт users.assumed_ready).
 */
export function seedFastLesson(tgId: number, microId: string): void {
  if (!microById(microId)) return;
  seedAssumed(db, tgId, [microId]);
  logEvent(tgId, `fast_seeded:${microId}`);
}
