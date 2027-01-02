# TelegramHSK — Вика, ИИ-репетитор по китайскому (HSK 1, 3.0)

Бот-репетитор по программе HSK 1 (3.0): **51 микроурок** (15 тем, 374 слова),
диалог-первый урок `WARMUP → TEXT → WORDS → NOTES → DRILL → SELF → SUMMARY`
(~5 минут) + fast-режим proven-уроков (~3 минуты). Каст из 5 персонажей,
событийные диалоги (setup/twist/resolution). Стек: Node.js 26 + TypeScript +
grammY + `node:sqlite` (DatabaseSync). Подробности: `docs/METHODOLOGY.md`,
`docs/USER_FLOW.md`, `docs/PILOT.md`, `docs/AUDIT.md`, `docs/FINAL_REPORT.md`,
`docs/PROGRESS.md`.

## Запуск

1. @BotFather → `/newbot` → токен.
2. `.env`: `BOT_TOKEN`, `GIGACHAT_CREDENTIALS` (Authorization key base64 от
   `ClientID:ClientSecret`; нужен для ИИ-онбординга/плана, `/homework`-легаси и
   `AI_SELF=1`; `AI_SELF=0` по умолчанию). При неверном ключе в логах будет
   `[ai] oauth 400 ...`, а онбординг сработает через эвристический fallback.
3. `npm ci`
4. dev: `npm run dev`. Продакшен: `npm run build && npm start` (pm2).
5. Аудио уже в репо (`assets/audio/`, 1094 mp3 + `manifest.json`). Регенерация:
   `npm run tts` (edge-tts: `zh-CN-XiaoxiaoNeural` женский / `zh-CN-YunxiNeural`
   мужской; fallback youdao/google/baidu с pitch-shift для Б, чтобы голоса были
   различимы; темп ~0.9×, паузы 250 мс (тишина edge обрезается), целые диалоги с паузами 400 мс).

### Проверки без живого Telegram

```bash
npm run typecheck   # tsc --noEmit → 0
npm run validate    # все уроки + банк + аудио-манифест → exit 0
npm run test        # юнит-тесты (fast-fail→full, assumed-гейт, /plan-детерминизм)
npm run smoke       # миграция v7, AI-онбординг (mock), план v8 modes, SELF/ролевая, SRS, ремедиация, retention
npm run metrics     # DAU/WAU, активация, D1/D7, воронка, онбординг, AI fallback, ремедиация
npm run content:build # src/data/bot/goals/*.json → lessons_content.ts
npm run docs:gen    # docs/SCHEMA_example.json + docs/PILOT.md из контента
```

## Что умеет

- **ИИ-онбординг**: `/start` → один открытый вопрос своими словами (кнопки —
  только fallback) → GigaChat (20с, 1 retry, `ai_cache`, строгая JSON-схема,
  защита от инъекций) строит профиль → адаптивный тест 5–8 заданий из
  `placement_bank.ts` (понимание диалога/реплики, пропуск в контексте, уместная
  реплика — НЕ «переведи слово»; адаптация уровня ±1; кэш заданий в БД) →
  персональный план: ОДИН канонический маршрут (v8) — order = ВСЕ 51 микро
  (гарантия покрытия силлабуса), режимы из placement: proven-уроки →
  `fast` (темы НЕ режутся и НЕ помечаются completed — покрываются fast),
  остальные → `full`; без AI-reordering. План
  v8 `{version:8, order[51], modes{microId:"full"|"fast"}, skips, pacing,
  goal_pack, packs_shown, rationale}`. `claimed_level=0` — без теста: мягкая
  тон-разминка → план с урока 1 (все full). Если ИИ недоступен/ответил
  невалидно — `heuristicProfile(text)` (работа/путешествия/учёба/для себя +
  уровень) ведёт к тому же плану; кнопки цели/уровня — только если текст не
  распознан. `/plan` — показать (modes + rationale), `/plan <текст>` —
  детерминированный парсер: «двое/быстрее» → 2 урока в день, «медленнее» → 1,
  «больше повторений» → review_density, «пропусти <тема>», «бонус <тема>»
  (грамматический порядок и modes не меняются).
- **Урок v8 (full, ~5 мин)**: событийный диалог каста (5 персонажей: 陈天中/
  白嘉悦/安娜/王芳/李明; карточки `src/data/bot/cast.ts`;
  setup/twist/resolution + «💡 Совет Вики» text-only); staged listening:
  аудио без текста → stage1-аудио-подсчёт «Сколько раз прозвучит «X»?» → gist
  → текст → detail **без перевода** (zh + пиньинь, сообщение с переводом
  удаляется); слова с якорями, POS, аудио и 🧩-компонентами (реальные, из
  CHISE IDS, ≥80%); NOTES: noticing + объяснение + КОНТРАСТНАЯ ПАРА +
  «Частая ошибка» + builder; structured input (si) на смысл целевой формы;
  drill с рециклингом прошлого урока (slot-шаг = заголовок ±1 токен со словом
  прошлого урока) и финальной трансформацией (≠ builder); SELF — мини-ролевая
  на 2 хода: партнёр = персонаж каста (имя бота), роль студента = цель
  (work→коллега, travel→портье, study→однокурсник, self→друг), recast,
  скелет без канонического ответа; бюджет ≤12 вопросов.
- **Fast-урок (~3 мин)**: TEXT (диалог сразу с текстом + совет → detail) →
  SI → DRILL → SELF → SUMMARY; без WARMUP/WORDS/NOTES. Ошибка на SI/DRILL →
  fast-fail: mode=full, completed снят, урок переделывается полным. Слова
  fast-урока → SRS source="assumed" (due +24ч, проверка с 2-го урока через
  WARMUP; assumed-ошибка → uncomplete + mode=full).
- **Бонус-паки**: после SUMMARY — «🎁 Бонус под твою цель» (4 цели × 15 тем =
  60 пакетов, 180 слов, 3–5 слов вне curriculum; 🔊 аудио + «➕ В мои слова»
  → SRS source="bonus"); не входят в i+1, не обязательны.
- **SRS**: математика прежняя (ошибка → +24ч/1/0; верно → ×2 до 16; архив
  interval≥16 && streak≥4; `answers_log`); warmup SRS-first (assumed только со
  2-го урока/после нового урока, первый урок без жёсткого провала); `/errors`
  с interleaving (≥1 старый элемент не из текущего урока); продукция при
  interval≥4; пустой due → «Всё повторено ✅ Следующее через ~Xч».
- **Адаптивная ремедиация**: ≥3 ошибки по grammar ref за 7 дней → авто-review
  (NOTES+si+drill, ~3 мин) перед следующим уроком, не чаще 1 раза/7 дней.
- **Надёжность**: per-user очередь, `state_version` в callback'ах, builder-picks
  в БД, `bot.catch`, graceful SIGTERM, legacy-состояния → WARMUP без потери
  `completed`, миграция БД v6.
- **Удержание**: streak 🔥, `/today` (план дня), напоминания (тихие часы 22–09,
  24–72ч, раз в день, ≤20 msg/s), `all_done`, `/help`, `/reset`, `/tones`,
  события и `npm run metrics`.
- **AI_SELF** (опционально): `AI_SELF=1` + GigaChat; таймаут 4с, строгий JSON,
  не отменяет L1–L4, ошибка → статический fallback; `ai_cache`.
- **Команды**: `/start`, `/today`, `/progress`, `/errors`, `/plan [текст]`,
  `/goal`, `/tones`, `/notifications on|off`, `/reset`, `/help`.

## Бэкапы БД

```bash
./scripts/backup.sh   # cp data/bot.db → backups/bot-YYYYMMDD-HHMMSS.db, хранит 7
```

Cron (ежедневно 03:30):

```cron
30 3 * * * cd /root/TelegramHSK && ./scripts/backup.sh >> /var/log/vika-backup.log 2>&1
```

## Схема БД (v7)

`users` (+ `picks`, `state_version`, `streak`, `last_active_date`, `reminders`,
`tz_offset`, `tones_weak`, `layout_shown`, `plan_date`, `last_reminder_date`,
`plan_json` (v8: order[51] + modes full/fast), `profile_json`, `placement_json`,
`assumed_ready`), `progress`, `srs_items` (+ `source`), `answers_log`,
`homework_checks`, `audio_cache`, `events`, `ai_cache`, `remedial_log`.
Миграция `user_version=7`: v6→v7 — plan_json → v8 (order пополняется до 51
микро, modes=все full, completed не трогаем); v5→v6 — план → v7;
v4→v5 — L15b→L15a / g15a1→g15b1 (`docs/MIGRATION.md`).

## Логи — памятка

### Куда пишутся логи
| Запуск | Где лог | Нюанс |
|---|---|---|
| `npm start` в терминале | в терминале | закрыл вкладку — бот умер |
| `pm2 start dist/bot.js --name vika` | `~/.pm2/logs/vika-out.log` и `vika-error.log` | переживает выход из ssh |
| `nohup npm start >> bot.log 2>&1 &` | `bot.log` в проекте | переживает выход из ssh |

На сервере бот живёт в `/root/TelegramHSK`.

### pm2
```bash
pm2 list
pm2 logs vika                # живой поток (Ctrl+C — выйти, бот не заденется)
pm2 logs vika --lines 200
pm2 restart vika             # ОБЯЗАТЕЛЬНО после деплоя
pm2 stop vika && pm2 start vika
pm2 flush vika
pm2 monit
```

### tail / grep
```bash
tail -f bot.log
grep -i "error" bot.log
grep -B5 "Error:" ~/.pm2/logs/vika-error.log | tail -40
```

### Что искать в логах Вики
- `запущен как @<имя>` — бот подключился (однажды, при старте).
- `FloodWait` / 429 — лимит Telegram.
- `TypeError`, `Cannot read properties`, `Error:` + стек — баг.
- `audio: missing local file` — нет mp3 (прогнать `npm run tts`).
- `GigaChat` / `ai_fallback` — ИИ недоступен (сработал fallback-путь).
- `SQLITE_` — права на `data/` или повреждённая БД (бэкапы).

### Правила
1. После деплоя (`git pull && npm ci && npm run build`) — `pm2 restart vika`.
2. Не убивать процесс «в лоб» — только через pm2.
3. Состояние пользователей в БД — после рестарта продолжение с того же шага.
4. Логи растут — раз в пару недель `pm2 flush vika`.
5. «Молчит/глючит» — сначала `pm2 logs vika --lines 100`.
