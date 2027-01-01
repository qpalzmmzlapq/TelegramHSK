// scripts/gen_docs.ts — генерирует docs/SCHEMA_example.json и docs/PILOT.md из актуального контента.
import { writeFileSync } from "node:fs";
import { lessonV5 } from "../src/content.js";
import { MICRO } from "../src/data/bot/curriculum.js";

const v = lessonV5("L01a");
writeFileSync("docs/SCHEMA_example.json", JSON.stringify(v, null, 2) + "\n");
const ids = ["L01a", "L04e"];
let md = "# PILOT — полные рендеры 2 пилотных уроков (схема v5)\n\n7 шагов: WARMUP → TEXT(staged: gist→текст→detail) → WORDS → NOTES(noticing+builder+si) → DRILL → SELF(ролевая 2 хода) → SUMMARY; все 4 цели.\n\n";
for (const id of ids) {
  const m = MICRO.find((x) => x.id === id)!;
  const lv = lessonV5(id);
  md += `## ${id} — ${m.title_zh} (${m.title_ru})\n\n### WARMUP\n- Ситуация + «через ~5 минут поймёшь диалог и сможешь ${lv.title_ru}» + 1 вопрос SRS-first (P1 due / P2 прошлый урок / P3 лёгкий тон-превью без провала).\n\n`;
  md += `### WORDS\n${lv.words.map((w) => `- **${w.zh}** \`${w.py}\` — ${w.ru} · якорь: «${w.anchor}» · 🧩 ${w.components.map((c) => c.ch + ": " + c.hint).join("; ")}`).join("\n")}\n\n`;
  md += `### NOTES\n- Якорь: «${lv.ruleAnchor}»\n- Правило: ${lv.grammar.zh} — ${lv.grammar.ru} (${lv.grammar.formula})\n- Объяснение: ${lv.grammar.explain}\n- Noticing: ${lv.noticing.q_ru} → [${lv.noticing.options_ru.join(" | ")}] (верно: ${lv.noticing.options_ru[lv.noticing.correct_index]})\n- Builder: ${lv.builder.prompt_ru} → ${lv.builder.answer.join(" ")}\n\n`;
  md += `### SI\n- ${lv.si.stimulus_zh} (${lv.si.stimulus_py}) — ${lv.si.options_ru.join(" / ")} (верно: ${lv.si.options_ru[lv.si.correct_index]}), форма: ${lv.si.target_form}\n\n`;
  md += `### DRILL\n${lv.drill.map((d, i) => `${i + 1}. [${d.kind}] ${d.prompt_ru} → ${d.answer.join(" ")}`).join("\n")}\n\n`;
  for (const g of ["travel", "work", "study", "self"] as const) {
    const t = lv.self.turns[g][0], t2 = lv.self.turns[g][1];
    md += `### SELF ${g}\n- Ход 1 (${t.role}): бот «${t.bot_zh}» (${t.bot_ru}) · задача: ${t.prompt_ru} · скелет: ${t.skeleton} · эталон: ${t.a_zh} — ${t.a_ru} · recast: ${t.recast_zh}\n- Ход 2: ${t2.prompt_ru} · скелет: ${t2.skeleton} · эталон: ${t2.a_zh} — ${t2.a_ru}\n\n`;
  }
  md += `### SUMMARY\n- can-do: ${lv.summary}; streak 🔥; «слова вернутся завтра» (=1 день); тизер следующего урока по плану.\n\n`;
  for (const g of ["travel", "work", "study", "self"] as const) {
    const gc = lv.goals[g];
    md += `#### ${g}\n- Ситуация: ${gc.situation}\n- Диалог:\n${gc.dialogue.map((l) => `  - ${l.speaker}: ${l.zh} (${l.py}) — ${l.ru}`).join("\n")}\n- Gist: ${gc.gist.q_ru} → [${gc.gist.options_ru.join(" / ")}] (верно: ${gc.gist.options_ru[gc.gist.correct_index]})\n- Detail: ${gc.comprehension.map((q) => `${q.q_ru} → [${q.options_ru.join(" / ")}]`).join("; ")}\n- Anchors: правило → «${gc.anchors.rule}»; слова: ${Object.entries(gc.anchors.words).map(([k, v]) => `${k}→«${v}»`).join(", ")}\n\n`;
  }
}
writeFileSync("docs/PILOT.md", md);
console.log("docs generated");
