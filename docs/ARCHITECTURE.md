# Архитектура бота (grammY, TypeScript, Node ≥ 20)

## Стек
grammY (long polling), node:sqlite, dotenv, tsx. Веба/React нет. Прокси между ботом и GigaChat нет.

## FSM (жёсткая машина состояний, хранится в users.state — переживает рестарт)
ONBOARD_LEVEL → ONBOARD_GOAL → ZERO_MODULE → (цикл урока) HOOK → WORDS → PATTERN(×правил) → DIALOGUE → SELF → SUMMARY → следующий урок; вне урока: SRS_FREE, PROGRESS.
Свободный текст принимается ТОЛЬКО в SELF (вопрос «про тебя»). Старые состояния сессий (WARMUP/THEORY/…) безопасно сбрасываются на начало урока через LEGACY_LESSON_STATES.

## Поток урока
HOOK: 1 карточка — обещание «через 5 минут ты скажешь …» + аудио заголовочной фразы + угадай перевод (3 кнопки).
WORDS: список слов урока (hanzi крупно, пиньинь, перевод, аудио по кнопке), затем мини-матчинг hanzi→перевод.
PATTERN(×N): на каждое правило — пример → формула (одна строка) → объяснение (≤3 предложения, без метаязыка) → продукция (собери из токенов builder) → ≤1 MCQ «какое предложение правильное?».
DIALOGUE: situation-строка по-русски + реплики «говорящий: zh/пиньинь/ru», слова урока — <b>жирным</b>. Аудио реплик: спикер А — google, спикер Б — youdao.
SELF: вопрос про ученика целевой структурой (你有…吗? → 我有…/我没有…), свободный ввод + кнопка-подсказка; ошибки → SRS.
SUMMARY: «теперь ты умеешь …» + когда слова вернутся в повторении → следующий урок.

Аудио-гигиена: каждое отправленное аудио трекается в audioMsgs; при любом переходе — `dropAudios` (deleteMessage). `sendAudio` (src/audio.ts) возвращает отправленное сообщение.

UX: все квизы (placement, тоны, правила, слова, listening, SRS) идут в ОДНОМ сообщении — `editQ` = `dropAudios` + `ctx.editMessageText` (ошибка «message is not modified» — тихо; прочая — fallback на новое сообщение). После ответа старые inline-кнопки исчезают — защита от stale-кликов по старым вопросам; во всех обработчиках — гарды по `state`+`step`.

Варианты ответов: всегда 6 (N_OPTS), генерация в src/options.ts (чистые функции, без сети):
- слова/SRS — дистракторы из базы слов (регистронезависимый дедуп);
- правила — 3 авторских wrong (lessons_content) + до 2 сгенерированных перестановок токенов (tokenizeZh: жадная сегментация + паттерны частиц; WRONG_BLOCKLIST против «случайно верных») + добор correct'ами других правил;
- listening — 4 варианта из контента + добор переводов из allowedUpTo(micro);
- позиция правильного детерминирована seed'ом (hash), повторов подряд нет.
Формат фидбека: «py (zh) — ru» (шаблоны praise/wrong в copy.ts, переменная {full}).

Callback-данные: `a:<scope>:...` — ответ (PL/TG/TW/L/WU/SF), `q:<scope>:<arg>` — переход внутри этапа (TH — старт теории, TG — следующее правило, D — теория→диалог, TW — словарный квиз, LS — в/по аудированию, L — следующее аудирование, B — builder, WU/SF/PL/ZT), `bi:<i>:<k>` — токен builder'а, `br` — заново (builder), `n:next` — переход шага.

## Таблицы (data/bot.db)
users(tg_id PK, level_start, goal, state, micro_id, step, is_pro, hw_count, hw_date, created_at)
progress(tg_id, micro_id, completed_at, PK(tg_id,micro_id))
srs_items(id PK, tg_id, kind[word|grammar], ref_id, due_at, interval_days, streak, last_result, UNIQUE(tg_id,kind,ref_id))
answers_log(id PK, tg_id, micro_id, kind, ref_id, correct, created_at)
homework_checks(id PK, tg_id, micro_id, payload_json, created_at)
audio_cache(key PK, file_id, created_at)

## Аудио
scripts/tts.ts: один раз синтез всех реплик/слов/listening → assets/audio/<sha1>.mp3. Два голоса: спикер А и нейтральные (слова/listening/тоны) — google translate_tts; спикер Б — youdao dictvoice (другой тембр). Ключ аудио учитывает голос: keyOf(text)=sha1(text), keyOfVoice(text,"B")=sha1("B\0"+text). Цепочка фолбэков: для А — google→youdao→baidu→streamelements, для Б — youdao→google→…; идемпотентно — файлы >512 байт пропускаются. Отправка: первый раз sendAudio → file_id в audio_cache; дальше по file_id. Нет аудио — отправляем текст, урок не блокируется.

## Персона (docs/PERSONA.md)
Тексты обвязки — из copy.ts через vika()/pick() (пулы 5–10, hash-выбор без повторов). Кнопки навигации — BTN. В mini_test/listening/builder кнопки = варианты ответа, без персоны. Стиль Вики в LLM — только поле comment.

## Гибрид
Детерминировано: онбординг, шаги урока, навигация, SRS, проверка mini_test, все варианты ответов (src/options.ts). LLM: проверка ДЗ (function_call), ролевой диалог (Phase 2), недельная сводка (Phase 2, опц.). LLM не решает, что показать.

## Инварианты
Персона не меняет FSM/SRS/базу; не ломает JSON; не заменяет SRS; не сленг. Закрытый словарь: только allowedUpTo(микро-урок).