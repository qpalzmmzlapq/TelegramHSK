// src/migrate.ts — маппинг прогресса старой разбивки (71 микроурок) → новой (49 микроуроков).
export const OLD_TO_NEW: Record<string, string[]> = {
  L01a: ["L01a"], L01b: ["L01b"], L01c: ["L01c"], L01d: ["L01b", "L01c"],
  L02a: ["L02a"], L02b: ["L02a"], L02c: ["L02c"], L02d: ["L02b"],
  L03a: ["L03a"], L03b: ["L03a", "L03b"], L03c: ["L03b"], L03d: ["L03b"], L03e: ["L03c"],
  L04a: ["L04a"], L04b: ["L04b"], L04c: ["L04b", "L04e"], L04d: ["L04c"], L04e: ["L04d"], L04f: ["L04d", "L04e"], L04g: ["L04d", "L04e"],
  L05a: ["L05a"], L05b: ["L05b"], L05c: ["L05a", "L05b"], L05d: ["L05c"], L05e: ["L05c"],
  L06a: ["L06a"], L06b: ["L06b"], L06c: ["L06c"], L06d: ["L06c"],
  L07a: ["L07a"], L07b: ["L07b"], L07c: ["L07c"], L07d: ["L07c"], L07e: ["L07d"],
  L08a: ["L08a"], L08b: ["L08b"], L08c: ["L08c", "L08a"], L08d: ["L08c"], L08e: ["L08d"], L08f: ["L08c", "L08d"], L08g: ["L08d"],
  L09a: ["L09a"], L09b: ["L09b"], L09c: ["L09c"], L09d: ["L09a", "L09b"], L09e: ["L09b", "L09c"],
  L10a: ["L10a"], L10b: ["L10b"], L10c: ["L10b"], L10d: ["L10c", "L10d"], L10e: ["L10c"], L10f: ["L10b", "L10c"], L10g: ["L10c"],
  L11a: ["L11a"], L11b: ["L11b"], L11c: ["L11c"], L11d: ["L11c"],
  L12a: ["L12a"], L12b: ["L12b"], L12c: ["L12c"], L12d: ["L12b"],
  L13a: ["L13a"], L13b: ["L13b"], L13c: ["L13c"], L13d: ["L13c"], L13e: ["L13b", "L13c"],
  L14a: ["L14a"], L14b: ["L14b"], L14c: ["L14c"],
  L15a: ["L15a"], L15b: ["L15a"],
};

// v4 (49 уроков) → v5 (48 уроков): L15b объединён в L15a (правило 也, 和 — заметка).
export const V4_TO_V5: Record<string, string[]> = { L15b: ["L15a"] };
export const V5_RULE_REMAP: Record<string, string> = { g15a1: "g15b1" };
