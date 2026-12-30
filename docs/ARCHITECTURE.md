<!-- docs/ARCHITECTURE.md (ЗАМЕНИТЬ целиком: aiogram УСТАРЕЛ, стек — grammY/TypeScript) -->
# Архитектура бота (grammY, TypeScript, Node ≥ 20)

## Стек
grammY (long polling), node:sqlite, dotenv, tsx. Веба/React нет. Прокси между ботом и GigaChat нет.

## FSM (жёсткая машина состояний, хранится в users.state — переживает рестарт)
ONBOARD_LEVEL → ONBOARD_GOAL → ZERO_MODULE → (цикл урока) WARMUP → DIALOGUE → THEORY → PRACTICE → HOMEWORK → следующий урок; вне урока: SRS_FREE, PROGRESS.
Свободный текст принимается и уходит в ИИ ТОЛЬКО в HOMEWORK. В остальных состояниях — подсказка «используй кнопки».

## Поток урока
WARMUP: 2–3 due-элемента из srs_items → мини-тест кнопками.
DIALOGUE: предзаписанное аудио (file_id из audio_cache) + реплики; вариант сюжета по цели (travel/work/study/self).
THEORY: карточки слов (иероглиф+пиньинь+перевод+аудио каждого) + формулы правил.
PRACTICE: listening (аудио→выбор) + builder (собрать фразу из кнопок); ошибка → сразу insert в srs_items.
HOMEWORK: 2–3 русских предложения → свободный текст → GigaChat (function_call check_homework) → comment Вики + разбор + ID ошибок → srs_items → следующий урок.

## Таблицы (data/bot.db)
users(tg_id PK, level_start, goal, state, micro_id, step, is_pro, hw_count, hw_date, created_at)
progress(tg_id, micro_id, completed_at, PK(tg_id,micro_id))
srs_items(id PK, tg_id, kind[word|grammar], ref_id, due_at, interval_days, streak, last_result, UNIQUE(tg_id,kind,ref_id))
answers_log(id PK, tg_id, micro_id, kind, ref_id, correct, created_at)
homework_checks(id PK, tg_id, micro_id, payload_json, created_at)
audio_cache(key PK, file_id, created_at)

## Аудио
scripts/tts.ts: один раз синтез всех реплик/слов/listening → assets/audio/<sha1>.mp3 (цепочка провайдеров без ключей: youdao → streamelements → baidu → google). Отправка: первый раз sendAudio → file_id в audio_cache; дальше по file_id. Нет аудио — отправляем текст, урок не блокируется.

## Персона (docs/PERSONA.md)
Тексты обвязки — из copy.ts через vika()/pick() (пулы 5–10, hash-выбор без повторов). Кнопки навигации — BTN. В mini_test/listening/builder кнопки = варианты ответа, без персоны. Стиль Вики в LLM — только поле comment.

## Гибрид
Детерминировано: онбординг, шаги урока, навигация, SRS, проверка mini_test. LLM: проверка ДЗ (function_call), ролевой диалог (Phase 2), недельная сводка (Phase 2, опц.). LLM не решает, что показать.

## Инварианты
Персона не меняет FSM/SRS/базу; не ломает JSON; не заменяет SRS; не сленг. Закрытый словарь: только allowedUpTo(микро-урок).