# Архитектура бота (grammY, TypeScript, Node 26)

## Стек
grammY (long polling), встроенный `node:sqlite` (DatabaseSync), dotenv, tsx,
pinyin-pro. Веба/React нет. Прокси между ботом и GigaChat нет.

## FSM (машина состояний в `users.state`, переживает рестарт)
`ONBOARD_LEVEL → ONBOARD_GOAL → PLACEMENT | ZERO_MODULE → (урок)
WARMUP → TEXT → WORDS → NOTES → DRILL → SELF → SUMMARY → следующий урок`;
вне урока: `SRS_FREE`, `PROGRESS`.
Свободный текст принимается ТОЛЬКО в SELF. Legacy-состояния
(`HOOK/PATTERN/DIALOGUE/THEORY/LISTENING/PRACTICE/HOMEWORK`) безопасно
переводятся на `WARMUP` текущего/первого незавершённого урока
(`LEGACY_LESSON_STATES`), `completed` сохраняется.

## Поток урока (v4)
- **WARMUP** (SRS-first): P1 самый просроченный неархивный due-элемент (любой
  урок, `ORDER BY due_at ASC`), P2 прошлый микроурок, P3 zero-тон; рендер
  RU→ZH/builder при `interval≥4`, иначе узнавание/MCQ; `source="assumed"` +
  ошибка → снять `completed` с микроурока.
- **TEXT**: ситуация + диалог цели (4–6 реплик, 2 голоса, hanzi+pinyin+ru,
  слова жирным) + один трек «▶️ Весь диалог» (паузы 400 мс, caption полного
  текста). Кнопки `🔁 Ещё раз` и `✅ Прослушал(а) — к вопросам`; comprehension
  (1–2 вопроса, 3 варианта) — только после нажатия.
- **WORDS**: слова с якорями «В диалоге: …», аудио по кнопке `🔊 слово`;
  матчинг ≤3 контентных слов (4 варианта).
- **NOTES**: ровно 1 правило (якорь → формула → объяснение ≤3 предложений),
  builder (title_zh, picks в `users.picks`), ≤1 MCQ (4 варианта).
- **DRILL**: 3 шага подстановочной цепочки (1 слот за шаг).
- **SELF**: лестница L1–L6 (`src/selfcheck.ts`), ИИ опционален (`AI_SELF=1`).
- **SUMMARY**: can-do + streak + «слова вернутся завтра» + тизер; all_done.

## Контент и валидатор
- `src/data/bot/curriculum.ts` — 49 микроуроков (15 тем, 301 слово), 1 правило.
- `src/data/bot/lessons_content.ts` — базовые диалоги/ситуации + авторские
  overrides; `src/content.ts` материализует `LessonV4` (4 цели: situation,
  dialogue, comprehension, anchors; слова, правило, builder, drill, self,
  grammarEx, summary). Пиньинь — pinyin-pro.
- `src/options.ts` — 4 варианта ответа, дистракторы, матчинг слов.
- `scripts/validate.ts` — проверки 5.1–5.19 по всем урокам × 4 целям + аудио.

## Кнопки, версии, очередь
- callback_data = `<payload>#<state_version>`; несовпадение версии → мягкий
  отказ без рендера.
- Все действия/отправки — через per-user очередь (`enqueue`, mutex), троттлинг
  ≤20 msg/s; `Promise.all` для пользовательских отправок не используется.
- `editQ` редактирует сообщение-вопрос; ошибка «message is not modified» тихо,
  прочая — fallback на новое сообщение.

## Таблицы (data/bot.db, user_version 4)
- `users(tg_id PK, level_start, goal, state, micro_id, step, is_pro, hw_count,
  hw_date, created_at, picks, state_version, streak, last_active_date,
  reminders, tz_offset, tones_weak, layout_shown, plan_date, last_reminder_date)`
- `progress(tg_id, micro_id, completed_at, PK(tg_id,micro_id))`
- `srs_items(id PK, tg_id, kind[word|grammar], ref_id, due_at, interval_days,
  streak, last_result, created_at, source[lesson|assumed], UNIQUE(tg_id,kind,ref_id))`
- `answers_log(id PK, tg_id, micro_id, kind, ref_id, correct, created_at)`
- `homework_checks(id PK, tg_id, micro_id, payload_json, created_at)`
- `audio_cache(key PK, file_id, created_at)`
- `events(id PK, tg_id, name, ts)`

Миграция — `src/db.ts` (ALTER TABLE + маппинг прогресса `src/migrate.ts`).

## Аудио
- `scripts/tts.ts`: предзапись в `assets/audio/<key>.mp3` + `manifest.json`.
  Голос А (google), Б (youdao); ключи `sha1(text)`, `sha1("B\0"+text)`,
  `sha1("DLG\0"+lesson+"\0"+goal)`. Темп 0.85×, паузы 200 мс, целые диалоги
  (паузы 400 мс). В рантайме — только локальные файлы; `audio_cache` хранит
  `file_id`; нет файла → текстовый fallback + лог.
- Уборка: аудио завершённых шагов старше текущего удаляется; аудио текущего шага
  не трогается (`audioByUser` + `stepKey`).

## Персона (docs/PERSONA.md)
Тексты обвязки — `src/data/bot/copy.ts` (`vika()`/`pick()`, пулы ≥5 для
warmup/summary). Кнопки навигации — `BTN`. LLM (`gigachat.ts`/`homework.ts`) —
legacy-домашка и опциональный `AI_SELF` (advisory, таймаут 4с).

## Инварианты
Персона не меняет FSM/SRS/базу; закрытый словарь: только `allowedUpTo` для
диалогов цели и пересечение горизонтов 4 целей для общих полей урока.
