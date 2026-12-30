<!-- docs/ARCHITECTURE.md -->
# Архитектура бота (aiogram 3)

## FSM (жёсткая машина состояний)
Состояния: `ONBOARD_LEVEL`, `ONBOARD_GOAL`, `ZERO_MODULE`, `WARMUP`, `DIALOGUE`, `THEORY`, `PRACTICE`, `HOMEWORK`, `SRS_FREE`, `DIALOGUE_ROLE`(фаза2), `PROGRESS`.
Правило: свободный текстовый ввод принимается и уходит в ИИ **только** в `HOMEWORK` (и `DIALOGUE_ROLE` в фазе 2). Во всех остальных состояниях бот реагирует только на кнопки; текстовый ввод вне HOMEWORK → подсказка «используйте кнопки».

## Поток урока
WARMUP: достать 2–3 due-элемента из srs_items → мини-тест кнопками.
DIALOGUE: отдать предзаписанный аудио (audio_file_id) + текст реплик; кнопки «дальше».
THEORY: карточки слов (иероглиф+пиньинь+перевод+аудио каждого) + формулы правил; кнопки.
PRACTICE: аудирование (аудио→выбор перевода) + конструктор (собрать фразу из кнопок-слов); ошибка → сразу insert в srs_items.
HOMEWORK: 2–3 русских предложения; принять свободный текст → GigaChat → объяснение + ID ошибок → insert в srs_items → next lesson.

## Таблицы (SQLite/Postgres)
users(id, tg_id, level_start, goal, is_pro, hw_checks_today, hw_date)
progress(user_id, micro_id, step, completed_at)
srs_items(id, user_id, kind[word|grammar], ref_id, due_at, interval_days, streak, last_result)
homework_checks(id, user_id, micro_id, payload_json, created_at)
audio_cache(key, tg_file_id)  // key = sha1(text+voice)
curriculum — НЕ в БД: `src/data/bot/curriculum.ts` (иммутабельный, версионируется git).

## Кэш аудио
TTS один раз до запуска → сохранить tg_file_id в audio_cache; отдавать тысячам юзеров мгновенно/бесплатно.

## Изоляция контекста ИИ
В промпт ДЗ передаём ТОЛЬКО: задания, ответ ученика, компактный JSON слов/правил текущего + пройденных уроков (не весь словарь). См. docs/GIGACHAT.md.

<!-- docs/ARCHITECTURE.md (обновлён: гибридная архитектура + слой персоны) -->
# Архитектура бота (aiogram 3) — логика неизменна

## FSM / поток урока / таблицы / кэш аудио / изоляция контекста
(без изменений — см. предыдущую версию)

## Гибридная архитектура (новое правило)
Детерминировано: онбординг, шаги урока (rule/example/vocab/mini_test/listening), навигация, SRS, проверка mini_test.
LLM: проверка ДЗ (обязательно, function_call check_homework), ролевой диалог (Phase 2), недельная сводка (Phase 2, опц.).
LLM не решает, что показать; только оценивает ответ и пишет comment.

## Слой персоны (новое)
`src/data/bot/copy.ts`: BOT_PROFILE, BTN, POOLS, pick()/render()/vika().
Тексты обвязки = vika(key, vars, userId, msgId) (пулы 5–10, hash-выбор без повторов).
Варианты mini_test/listening = из curriculum, НЕ из POOLS.
Стиль Вики в LLM — только comment; схема function_call фиксирована.

## Инварианты
Персонаж не меняет FSM/SRS/базу; не ломает JSON; не заменяет SRS; не сленг.