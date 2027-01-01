# Архитектура бота (grammY, TypeScript, Node 26) — flow v7

## Стек
grammY (long polling), `node:sqlite` (DatabaseSync), dotenv, tsx, pinyin-pro;
аудио — edge-tts (python, предзапись), ffmpeg/ffprobe; ИИ — GigaChat (`src/ai.ts`).

## FSM (`users.state`, переживает рестарт)
`ONBOARD_FREE → (ADAPTIVE_TEST | ZERO_SOFT) → WARMUP → TEXT(staged) → WORDS →
NOTES(noticing+builder+si) → DRILL → SELF(ролевая 2 хода) → SUMMARY → следующий
урок плана`; вне урока: `SRS_FREE`, `REMEDIAL`, `PROGRESS`, fallback
`ONBOARD_GOAL → ONBOARD_LEVEL`; `/tones` использует `ZERO_MODULE`.
Legacy-состояния (`HOOK/PATTERN/DIALOGUE/THEORY/LISTENING/PRACTICE/HOMEWORK`)
→ WARMUP текущего/первого незавершённого урока, `completed` сохраняется.

## Онбординг и план
- `src/ai.ts`: единый GigaChat-клиент (OAuth token cache, таймауты, retry,
  `ai_cache`, `extractJson`, `aiJson` c повтором при невалидном JSON, логи
  `[ai] oauth/chat/fallback` без секретов, событие `ai_fallback`).
- `src/onboarding.ts`: свободный текст → `parseProfile` (20с, retry, строгий/
  толерантный JSON-профиль, `ai_cache`); при сбое — `heuristicProfile(text)`
  (работа/путешествия/учёба/для себя + уровень). Персонализация детерминированная
  (работает без ИИ): токены текста пользователя (`profileTokens`, стоп-список,
  совпадение 3-символьных префиксов) → `microRelevance`/`rankedParents`.
  `claimed_level=0` — без теста (`ZERO_SOFT`); иначе `ADAPTIVE_TEST` из
  `placement_bank.ts` (48 заданий, старт по заявленному уровню, задание уровня
  выбирается по релевантности к тексту профиля, ±1 адаптация, кэш
  `users.placement_json`) → `provenMicros` → `completed` + `seedAssumed` +
  `users.assumed_ready=0` → `buildPlan` v7: ОДИН канонический маршрут —
  `order` = порядок MICRO (база 1–4 первой), без AI-reordering тем; план
  `{version:7, order, skips, pacing{lessons_per_day, review_density},
  goal_pack, rationale, source:"canonical"}` в `users.plan_json`; миграция
  БД v5→v6 переписывает plan_json (completed не трогаем).
- `/plan [текст]` — детерминированный парсер (`parsePlanRequest`/
  `applyPlanRequest`): «двое/быстрее/2 урока» → lessons_per_day=2;
  «медленнее» → 1; «больше повторений» → review_density=high;
  «пропусти <тема>/N» → skips; «бонус <тема>/N» → goal_pack=parent.
  Грамматический порядок НЕ меняется; не распознано → план не меняется.
- Скрипты: `scripts/build_content.ts` (`npm run content:build`),
  `scripts/gen_docs.ts` (`npm run docs:gen`), `scripts/edge_batch.py`
  (пакетный edge-tts с кэшем `/tmp/hsk-edge-cache`).

## Поток урока
- **WARMUP**: SRS-first (P1 самый просроченный неархивный due; P2 прошлый урок
  плана; P3 лёгкий тон-превью без провала); assumed — только при
  `assumed_ready=1` (со 2-го урока/после нового), мягкая формулировка; без
  формул-метаязыка.
- **TEXT**: `s1` — ситуация + аудио без текста + кнопки «✅ Прослушал» /
  «🔁 Ещё раз» / «🙈 Показать текст сразу»; `s1q` — stage1 аудио-подсчёт
  «Сколько раз прозвучит «X»?» (3 числовых варианта, a:TC:<opt>, 🔁, 🙈);
  `gq` — gist (3 варианта, a:TG:<opt>); `s2` — текст построчно (hanzi +
  пиньинь + ru, слова жирным) + аудио с полным caption + кнопка «К деталям»;
  `dq` — detail-вопрос: диалог показывается повторно **без перевода**
  (zh + пиньинь, `dialogueHtml(..., false)`), сообщение s2 с переводом
  удаляется (трекинг `dlgTextByUser`), ответ из ru-строк.
- **WORDS**: якоря, 🔊 по кнопке, 🧩 компоненты (CHISE IDS), интерактив ≤2
  (`wordTasks`: форматы zh_ru / ru_zh / audio_zh / odd, ротация по id урока).
- **NOTES**: noticing (3 формулировки) → builder (picks в `users.picks`) → SI
  (`renderSi`: стимул + аудио + 3 смысла) → DRILL.
- **DRILL**: 2 шага (slot → transform), interleaving, финал ≠ builder.
- **SELF**: 2 хода (`buildSelfV5`: a_zh = title_zh или SELF_OVERRIDES; ход 2 —
  вопрос/отрицание, оверрайды a2_zh), скелет `我有___`, лестница L1–L6
  (`src/selfcheck.ts`, `ai.ts` 4с advisory), recast при ошибке, мягкий SRS
  главного правила; роль партнёра по цели (goal = flavor: GOAL_ROLE/GOAL_FRAME).
- **SUMMARY**: can-do + streak + «завтра» + тизер по плану; `assumed_ready=1`;
  затем «🎁 Бонус под твою цель» (`maybeBonusPack`: pack = цель × тема,
  `packs_shown` в plan_json; «➕ В мои слова» → `addBonus` → srs source="bonus").
- **REMEDIAL**: ≥3 ошибки по grammar ref за 7 дней → review (noticing → si →
  drill), `remedial_log`, событие `remedial_inserted`.

## Контент и валидатор
- `src/data/bot/curriculum.ts` — 48 микроуроков (15 тем, 301 слово),
  1 правило, слова 5–8 контентных на микро.
- `src/data/bot/goals/batch*.json` → `scripts/build_content.ts` →
  `src/data/bot/lessons_content.ts` (ОДИН канонический диалог на урок:
  {situation, dialogue, gist, stage1, si, notice}).
- `src/content.ts` — `lessonV5()`: py через pinyin-pro, detail-вопросы, якоря,
  компоненты (`components.ts`), noticing, builder, si, drill (overrides),
  SELF-ролевая (accepts/recast), grammarEx.
- `src/options.ts` — 4 варианта, дистракторы, `wordTasks`.
- `scripts/validate.ts` — 4.x (i+1-горизонт, substantiality, stage1, SELF/WORDS,
  packs) + 7.x (структура/аудио/пиньинь) по 48 урокам + банк; цель: 0 ошибок.

## Кнопки/очередь/аудио
- callback = `<payload>#<state_version>`, несовпадение → мягкий отказ.
- per-user очередь (`enqueue`), троттлинг ≤20 msg/s, без `Promise.all`.
- `scripts/tts.ts` + `scripts/edge_batch.py`: edge-tts A=`zh-CN-XiaoxiaoNeural`,
  B=`zh-CN-YunxiNeural`, rate −10%, паузы 250 мс (тишина edge обрезается); целые диалоги (400 мс);
  fallback youdao/google/baidu + pitch-shift для Б; манифест v3 (sha1, text,
  voice, engine, duration_ms, kind, lesson, goal); ключи
  `sha1("A\0"+text)`/`sha1("B\0"+text)`/`sha1("DLG\0"+id)` (v7: без goal —
  один диалог на урок).
- В рантайме только локальные файлы; `audio_cache` (file_id); аудио завершённых
  шагов старше текущего удаляется (`audioByUser` + `stepKey`).

## Таблицы (`data/bot.db`, `user_version 6`)
`users` (+ `picks, state_version, streak, last_active_date, reminders,
tz_offset, tones_weak, layout_shown, plan_date, last_reminder_date, plan_json,
profile_json, placement_json, assumed_ready`), `progress`, `srs_items` (+
`source`), `answers_log`, `homework_checks`, `audio_cache`, `events`,
`ai_cache`, `remedial_log`.

## Инварианты
Персона не меняет FSM/SRS/базу; закрытый словарь: i+1 = канонический префикс
MICRO + слова урока (`canonicalAllowed`), общие поля — собственные слова;
пиньинь/глоссы единые; SRS-математика неизменна.
