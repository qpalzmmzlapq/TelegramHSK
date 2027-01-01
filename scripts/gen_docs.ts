// scripts/gen_docs.ts — генерирует docs/SCHEMA_example.json и docs/PILOT.md из актуального контента (схема v7).
import { writeFileSync } from "node:fs";
import { lessonV5, GOAL_ROLE } from "../src/content.js";
import { MICRO } from "../src/data/bot/curriculum.js";
import { packFor } from "../src/data/bot/goal_packs.js";

const v = lessonV5("L01a");
writeFileSync("docs/SCHEMA_example.json", JSON.stringify(v, null, 2) + "\n");
const ids = ["L01a", "L04e"];
let md = "# PILOT — полные рендеры 2 пилотных уроков (схема v7)\n\n7 шагов: WARMUP → TEXT(staged: слушание → stage1-подсчёт → gist → текст → detail) → WORDS → NOTES(noticing+builder+si) → DRILL → SELF(ролевая 2 хода, роль = цель) → SUMMARY + 🎁 bonus-pack.\n\nЦель не меняет контент — только роль партнёра в ролевой и строку-фрейм.\n\n";
for (const id of ids) {
  const m = MICRO.find((x) => x.id === id)!;
  const lv = lessonV5(id);
  md += `## ${id} — ${m.title_zh} (${m.title_ru})\n\n### WARMUP\n- Ситуация + «через ~5 минут поймёшь диалог и сможешь ${lv.title_ru}» + строка-фрейм цели + 1 вопрос SRS-first (P1 due / P2 прошлый урок / P3 лёгкий тон-превью без провала).\n\n`;
  md += `### TEXT\n- Ситуация: ${lv.text.situation}\n- Диалог:\n${lv.text.dialogue.map((l) => `  - ${l.speaker}: ${l.zh} (${l.py}) — ${l.ru}`).join("\n")}\n- Stage1 (аудио-подсчёт): ${lv.text.stage1.q_ru} → [${lv.text.stage1.options.join(" | ")}] (верно: ${lv.text.stage1.options[lv.text.stage1.correct_index]})\n- Gist: ${lv.text.gist.q_ru} → [${lv.text.gist.options_ru.join(" / ")}] (верно: ${lv.text.gist.options_ru[lv.text.gist.correct_index]})\n- Detail: ${lv.text.comprehension.map((q) => `${q.q_ru} → [${q.options_ru.join(" / ")}]`).join("; ")}\n\n`;
  md += `### WORDS\n${lv.words.map((w) => `- **${w.zh}** \`${w.py}\` — ${w.ru} · якорь: «${w.anchor}» · 🧩 ${w.components.map((c) => c.ch + ": " + c.hint).join("; ")}`).join("\n")}\n\n`;
  md += `### NOTES\n- Якорь: «${lv.ruleAnchor}»\n- Правило: ${lv.grammar.zh} — ${lv.grammar.ru} (${lv.grammar.formula})\n- Объяснение: ${lv.grammar.explain}\n- Noticing: ${lv.noticing.q_ru} → [${lv.noticing.options_ru.join(" | ")}] (верно: ${lv.noticing.options_ru[lv.noticing.correct_index]})\n- Builder: ${lv.builder.prompt_ru} → ${lv.builder.answer.join(" ")}\n\n`;
  md += `### SI\n- ${lv.si.stimulus_zh} (${lv.si.stimulus_py}) — ${lv.si.options_ru.join(" / ")} (верно: ${lv.si.options_ru[lv.si.correct_index]}), форма: ${lv.si.target_form}\n- Почему: ${lv.si.why_ru}\n\n`;
  md += `### DRILL\n${lv.drill.map((d, i) => `${i + 1}. [${d.kind}] ${d.prompt_ru} → ${d.answer.join(" ")}`).join("\n")}\n\n`;
  const t = lv.self.turns[0], t2 = lv.self.turns[1];
  md += `### SELF (роль по цели: ${Object.entries(GOAL_ROLE).map(([g, r]) => `${g}=${r.role}`).join(", ")})\n- Ход 1 (${t.role}): бот «${t.bot_zh}» (${t.bot_ru}) · задача: ${t.prompt_ru} · скелет: ${t.skeleton} · эталон: ${t.a_zh} — ${t.a_ru} · recast: ${t.recast_zh}\n- Ход 2: ${t2.prompt_ru} · скелет: ${t2.skeleton} · эталон: ${t2.a_zh} — ${t2.a_ru}\n\n`;
  const pack = packFor("self", m.parent);
  if (pack) md += `### BONUS PACK (цель self, тема ${m.parent})\n- ${pack.title_ru}: ${pack.words.map((w) => `${w[0]} (${w[1]}) — ${w[2]}`).join("; ")}\n\n`;
  md += `### SUMMARY\n- can-do: ${lv.summary}; streak 🔥; «слова вернутся завтра» (=1 день); тизер следующего урока по каноническому плану.\n\n`;
}
writeFileSync("docs/PILOT.md", md);
console.log("docs generated");
