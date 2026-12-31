# Архитектура бота (grammY, TypeScript, Node ≥ 20)

## Стек
grammY (long polling), node:sqlite, dotenv, tsx. Веба/React нет. Прокси между ботом и GigaChat нет.

## FSM (жёсткая машина состояний, хранится в users.state — переживает рестарт)
ONBOARD_LEVEL → ONBOARD_GOAL → ZERO_MODULE → (цикл урока) WARMUP → THEORY → DIALOGUE → LISTENING → PRACTICE → HOMEWORK → следующий урок; вне урока: SRS_FREE, PROGRESS.
Свободный текст принимается и уходит в ИИ ТОЛЬКО в HOMEWORK. В остальных состояниях — подсказка «используй кнопки».

## Поток урока (одна карточка: вопрос → фидбек → следующий вопрос)
WARMUP: 2–3 due-элемента из srs_items → мини-тест кнопками, в одной карточке (выбор → фидбек → кнопка «дальше»).
THEORY: сначала карточка-шапка: тема урока + список грамматик урока (отдельно), кнопка «Начнём →». Потом на каждое правило ОДНА карточка: формула → объяснение (поле G.explain в curriculum) → пример → мини-проверка «какое предложение правильное?» (6 вариантов).
DIALOGUE: карточка диалога: вариант сюжета по цели (travel/work/study/self), реплики «говорящий: zh / пиньинь / ru»; слова урока, встречающиеся в репликах, — <b>жирным</b>; под диалогом — список всех слов урока. Диалоги короткие и естественные (слова не втиснуты все в одну реплику); любой иероглиф реплики сегментируется по allowedUpTo(урок) — forward-max, scripts/validate.ts. После карточки — аудио каждой реплики (предзаписанное, file_id из audio_cache): спикер А — голос google, спикер Б — голос youdao (разные, чтобы диалог не звучал монотонно). Кнопка «Проверить слова →» → 4 словарных вопроса (в карточке).
LISTENING: отдельное состояние, 3× аудирование (аудио → 6 вариантов «что прозвучало?») — в карточке и в подписи к аудио БЕЗ иероглифов (их и надо угадать на слух).
PRACTICE: 3× builder (собрать фразу из токенов; использованный токен исчезает из кнопок, есть «↩️ Заново»). Ошибки → сразу insert в srs_items.
HOMEWORK: 2 русских предложения → свободный текст → GigaChat (function_call check_homework) → comment Вики + разбор + ID ошибок → srs_items → следующий урок.

Аудио-гигиена: каждое отправленное аудио-сообщение трекается в audioMsgs (Map tg_id → [{chatId, msgId}]); при любом переходе (`editQ`/toListening/toDialogue) — `dropAudios` через `ctx.api.deleteMessage`, чтобы старые аудио не играли после новых. `sendAudio` (src/audio.ts) возвращает отправленное сообщение.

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