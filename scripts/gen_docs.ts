// scripts/gen_docs.ts — генерирует docs/SCHEMA_example.json и docs/PILOT.md из актуального
// контента (flow v8): 3 пилота — full-урок, fast-урок, bonus-pack+совет.
import { writeFileSync } from "node:fs";
import { lessonV5, GOAL_ROLE } from "../src/content.js";
import { MICRO, POS_MAP } from "../src/data/bot/curriculum.js";
import { packFor } from "../src/data/bot/goal_packs.js";
import { CAST_BY_KEY } from "../src/data/bot/cast.js";

const v = lessonV5("L01a");
writeFileSync("docs/SCHEMA_example.json", JSON.stringify(v, null, 2) + "\n");

const id = "L01a";
const m = MICRO.find((x) => x.id === id)!;
const lv = lessonV5(id);
const gc = lv.text;
const castA = gc.cast?.[0] ? CAST_BY_KEY[gc.cast[0]] : undefined;
const castB = gc.cast?.[1] ? CAST_BY_KEY[gc.cast[1]] : undefined;
const castLine = [castA, castB].filter(Boolean).map((c) => `${c!.ru} (${c!.name})`).join(" / ");
const ev = gc.event;
const evLine = ev ? `Завязка: ${ev.setup} · Твист: ${ev.twist} · Развязка: ${ev.resolution}` : "";

let md = "# PILOT — полные рендеры 3 пилотных сценариев (flow v8)\n\n";
md += "**Full-урок (~5 мин, 7 шагов):** WARMUP → TEXT (staged: слушание → stage1-подсчёт → gist → текст+совет → detail) → WORDS → NOTES (noticing + builder + SI) → DRILL → SELF (ролевая 2 хода, роль = цель, партнёр = каст) → SUMMARY + 🎁 bonus-pack.\n\n";
md += "**Fast-урок (~3 мин, 4 шага):** TEXT (диалог сразу с текстом + совет → detail) → SI → DRILL → SELF → SUMMARY. Без WARMUP-вопроса/WORDS/NOTES. Режим — из плана: placement-тест даёт fast proven-урокам (темы НЕ режутся и не помечаются completed — они покрываются fast), остальные — full. /plan показывает modes + rationale; /plan <текст> — темп/пропуски/бонус (детерминированно, без ИИ).\n\n";
md += "**Fast-fail** (ошибка на SI или DRILL в fast-уроке) → mode=full, completed снят, урок переделывается полным (7 шагов). Слова fast-урока → SRS source=\"assumed\" (due +24ч, проверка с 2-го урока через WARMUP; assumed-ошибка → uncomplete + mode=full). Цели влияют только на pacing/review_density/goal_packs/роль в ролевой/фреймы.\n\n";

md += `## 1. ${id} — ${m.title_zh} (${m.title_ru}) — FULL-УРОК (7 шагов)\n\n`;
if (castLine) md += `Каст: А = ${castA ? `${castA.ru} (${castA.name} ${castA.pinyin})` : ""}, Б = ${castB ? `${castB.ru} (${castB.name} ${castB.pinyin})` : ""}.\n\n`;
if (evLine) md += `Событие: ${evLine}.\n\n`;
md += `### WARMUP\n- Ситуация + «через ~5 минут поймёшь диалог и сможешь ${lv.title_ru}» + строка-фрейм цели + 1 вопрос SRS-first (P1 due / P2 прошлый урок / P3 лёгкий тон-превью без провала).\n\n`;
md += `### TEXT\n- Ситуация: ${gc.situation}\n- Диалог:\n${gc.dialogue.map((l) => `  - ${l.speaker}: ${l.zh} (${l.py}) — ${l.ru}`).join("\n")}\n- Stage1 (аудио-подсчёт): ${gc.stage1.q_ru} → [${gc.stage1.options.join(" | ")}] (верно: ${gc.stage1.options[gc.stage1.correct_index]})\n- Gist: ${gc.gist.q_ru} → [${gc.gist.options_ru.join(" / ")}] (верно: ${gc.gist.options_ru[gc.gist.correct_index]})\n- Совет (после текста, text-only, в TTS не озвучивается): 💡 ${gc.tip_ru}\n- Detail: ${gc.comprehension.map((q) => `${q.q_ru} → [${q.options_ru.join(" / ")}]`).join("; ")}\n\n`;
md += `### WORDS\n${lv.words.map((w) => `- **${w.zh}** ${POS_MAP[w.zh] ? `(${POS_MAP[w.zh]}) ` : ""}\`${w.py}\` — ${w.ru} · якорь: «${w.anchor}» · 🧩 ${w.components.map((c) => c.ch + ": " + c.hint).join("; ")}`).join("\n")}\n\n`;
md += `### NOTES\n- Якорь: «${lv.ruleAnchor}»\n- Правило: ${lv.grammar.zh} — ${lv.grammar.ru} (${lv.grammar.formula})\n- Объяснение: ${lv.grammar.explain}\n${lv.grammar.contrast ? `- Контрастная пара: ✅ «${lv.grammar.contrast.ok_zh}» — ${lv.grammar.contrast.ok_ru} / ❌ «${lv.grammar.contrast.bad_zh}» — ${lv.grammar.contrast.bad_ru}\n` : ""}${lv.grammar.freq_err_ru ? `- Частая ошибка: ${lv.grammar.freq_err_ru}\n` : ""}- Noticing: ${lv.noticing.q_ru} → [${lv.noticing.options_ru.join(" | ")}] (верно: ${lv.noticing.options_ru[lv.noticing.correct_index]})\n- Builder: ${lv.builder.prompt_ru} → ${lv.builder.answer.join(" ")}\n\n`;
md += `### SI\n- ${lv.si.stimulus_zh} (${lv.si.stimulus_py}) — ${lv.si.options_ru.join(" / ")} (верно: ${lv.si.options_ru[lv.si.correct_index]}), форма: ${lv.si.target_form}\n- Почему: ${lv.si.why_ru}\n\n`;
md += `### DRILL\n${lv.drill.map((d, i) => `${i + 1}. [${d.kind}] ${d.prompt_ru} → ${d.answer.join(" ")}`).join("\n")}\n\n`;
{
  const t = lv.self.turns[0], t2 = lv.self.turns[1];
  md += `### SELF (роль по цели: ${Object.entries(GOAL_ROLE).map(([g, r]) => `${g}=${r.role}`).join(", ")})\n- Ход 1 (${t.role}): бот «${t.bot_zh}» (${t.bot_ru}) · задача: ${t.prompt_ru} · скелет: ${t.skeleton} · эталон: ${t.a_zh} — ${t.a_ru} · recast: ${t.recast_zh}\n- Ход 2: ${t2.prompt_ru} · скелет: ${t2.skeleton} · эталон: ${t2.a_zh} — ${t2.a_ru}\n\n`;
}
const pack1 = packFor("self", m.parent);
if (pack1) md += `### BONUS PACK (цель self, тема ${m.parent})\n- ${pack1.title_ru}: ${pack1.words.map((w) => `${w[0]} (${w[1]}) — ${w[2]}`).join("; ")}\n\n`;
md += `### SUMMARY\n- can-do: ${lv.summary}; streak 🔥; «слова вернутся завтра» (=1 день); тизер следующего урока по каноническому плану.\n\n`;

md += `## 2. ${id} — ${m.title_zh} (${m.title_ru}) — FAST-УРОК (~3 мин, 4 шага)\n\n`;
md += `- Placement: студент с базой прошёл входной тест, ${id} — proven → mode=fast в плане (урок НЕ помечен completed — покрывается fast). Слова+правила урока → SRS source=\"assumed\" (due +24ч).\n\n`;
md += `### TEXT (шаг 1: диалог + текст сразу)\n- Ситуация: ${gc.situation}\n- Диалог сразу с текстом (слова урока — жирным) + 🎧 аудио целиком; НЕТ слушания без текста, НЕТ stage1-подсчёта, НЕТ gist.\n${gc.dialogue.map((l) => `  - ${l.speaker}: ${l.zh} (${l.py}) — ${l.ru}`).join("\n")}\n- 💡 Совет Вики (text-only): ${gc.tip_ru}\n- Detail (без перевода): ${gc.comprehension.map((q) => `${q.q_ru} → [${q.options_ru.join(" / ")}]`).join("; ")}\n\n`;
md += `### SI (шаг 2: применение формы к смыслу)\n- ${lv.si.stimulus_zh} (${lv.si.stimulus_py}) — ${lv.si.options_ru.join(" / ")} (верно: ${lv.si.options_ru[lv.si.correct_index]}), форма: ${lv.si.target_form}\n- Ошибка здесь в fast-режиме → fast-fail (см. ниже).\n\n`;
md += `### DRILL (шаг 3: подстановочная цепочка)\n${lv.drill.map((d, i) => `${i + 1}. [${d.kind}] ${d.prompt_ru} → ${d.answer.join(" ")}`).join("\n")}\n- Ошибка на любом шаге в fast-режиме → fast-fail.\n\n`;
{
  const t = lv.self.turns[0], t2 = lv.self.turns[1];
  md += `### SELF (шаг 4: ролевая 2 хода, роль = цель, партнёр = каст)\n- Ход 1 (${t.role}): бот «${t.bot_zh}» (${t.bot_ru}) · задача: ${t.prompt_ru} · скелет: ${t.skeleton}\n- Ход 2: ${t2.prompt_ru} · скелет: ${t2.skeleton}\n\n`;
}
md += `### SUMMARY (fast)\n- can-do: ${lv.summary}; слова → SRS source=\"assumed\" (проверка с разминки следующего урока; assumed-ошибка → урок вернётся полным);\n- **fast-fail:** ошибка на SI или DRILL → mode=full в плане, completed снят (если был), урок переделывается полным (WARMUP → … 7 шагов). SELF-ошибку fast-fail НЕ вызывает (мягкий recast).\n\n`;

const goal3 = "work";
const pack3 = packFor(goal3, m.parent);
md += `## 3. BONUS-PACK + СОВЕТ (${id}, цель: ${goal3}, тема ${m.parent})\n\n`;
md += `### 💡 Совет Вики\n- Показывается после текста (в full и fast), text-only — в аудио-манифест НЕ входит: «${gc.tip_ru}»\n\n`;
if (pack3) {
  md += `### 🎁 Бонус-пак (один раз на тему)\n- ${pack3.title_ru}: ${pack3.words.map((w) => `${w[0]} (${w[1]}) — ${w[2]}`).join("; ")}\n- 🔊 — послушать слово; ➕ — в «мои слова» (SRS source=\"bonus\", due +24ч). Пакеты дизъюнктны с курсом и не влияют на i+1 и план.\n\n`;
}
md += `- Роль партнёра в SELF и строка-фрейм зависят от цели (${Object.entries(GOAL_ROLE).map(([g, r]) => `${g}=${r.role}`).join(", ")}); порядок и контент плана цель не меняют.\n`;

writeFileSync("docs/PILOT.md", md);
console.log("docs generated");
