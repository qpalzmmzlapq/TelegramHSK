# TelegramHSK — Вика, ИИ-репетитор по китайскому (HSK 1, 3.0)

Бот-репетитор по программе HSK 1 (3.0): **48 микроуроков** (15 тем, 301 слово),
диалог-первый урок `WARMUP → TEXT → WORDS → NOTES → DRILL → SELF → SUMMARY`
(~5 минут). Стек: Node.js 26 + TypeScript + grammY + `node:sqlite`
(DatabaseSync). Подробности: `docs/METHODOLOGY.md`, `docs/USER_FLOW.md`,
`docs/PILOT.md`, `docs/AUDIT.md`, `docs/FINAL_REPORT.md`, `docs/PROGRESS.md`.

## Запуск

1. @BotFather → `/newbot` → токен.
2. `.env`: `BOT_TOKEN`, `GIGACHAT_CREDENTIALS` (Authorization key base64 от
   `ClientID:ClientSecret`; нужен для ИИ-онбординга/плана, `/homework`-легаси и
   `AI_SELF=1`; `AI_SELF=0` по умолчанию). При неверном ключе в логах будет
   `[ai] oauth 400 ...`, а онбординг сработает через эвристический fallback.
3. `npm ci`
4. dev: `npm run dev`. Продакшен: `npm run build && npm start` (pm2).
5. Аудио уже в репо (`assets/audio/`, 925 mp3 + `manifest.json`). Регенерация:
   `npm run tts` (edge-tts: `zh-CN-XiaoxiaoNeural` женский / `zh-CN-YunxiNeural`
   мужской; fallback youdao/google/baidu с pitch-shift для Б, чтобы голоса были
   различимы; темп ~0.9×, паузы 250 мс (тишина edge обрезается), целые диалоги с паузами 400 мс).

### Проверки без живого Telegram

```bash
npm run typecheck   # tsc --noEmit → 0
npm run validate    # все уроки + банк + аудио-манифест → exit 0
npm run smoke       # миграция v6, AI-онбординг (mock), план, SELF/ролевая, SRS, ремедиация, retention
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
  персональный план: ОДИН канонический маршрут (v7) — порядок тем зафиксирован
  грамматикой (база 1–4 первой, далее порядок MICRO), без AI-reordering; план
  v7 `{version:7, order, skips, pacing, goal_pack, rationale}`.
  `claimed_level=0` — без теста: мягкая тон-разминка → план с урока 1.
  Если ИИ недоступен/ответил невалидно — `heuristicProfile(text)` (работа/
  путешествия/учёба/для себя + уровень) ведёт к тому же плану; кнопки
  цели/уровня — только если текст не распознан. `/plan` — показать,
  `/plan <текст>` — детерминированный парсер: «двое/быстрее» → 2 урока в день,
  «медленнее» → 1, «больше повторений» → review_density, «пропусти <тема>»,
  «бонус <тема>» (грамматический порядок не меняется).
- **Урок v7**: ОДИН канонический диалог на урок (цель = flavor: роль партнёра
  в SELF + строка-фрейм в WARMUP); staged listening: аудио без текста →
  stage1-аудио-подсчёт «Сколько раз прозвучит «X»?» → gist → текст → detail
  **без перевода** (zh + пиньинь, сообщение с переводом удаляется); слова с
  якорями, аудио и 🧩-компонентами (реальные, из CHISE IDS); noticing
  (выбор формулировки правила) + builder; structured input (si) на смысл
  целевой формы; drill с interleaving и финальной трансформацией (≠ builder);
  SELF — мини-ролевая на 2 хода с recast и скелетом без канонического ответа;
  разнообразие форматов и бюджет ≤12 вопросов; ≥1 закрытая аудио-задача в
  WORDS.
- **Бонус-паки**: после SUMMARY — «🎁 Бонус под твою цель» (4 цели × 11 тем,
  3–5 слов вне curriculum; 🔊 аудио + «➕ В мои слова» → SRS source="bonus");
  не входят в i+1, не обязательны.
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

## Схема БД (v6)

`users` (+ `picks`, `state_version`, `streak`, `last_active_date`, `reminders`,
`tz_offset`, `tones_weak`, `layout_shown`, `plan_date`, `last_reminder_date`,
`plan_json` (v7 канонический), `profile_json`, `placement_json`,
`assumed_ready`), `progress`, `srs_items` (+ `source`), `answers_log`,
`homework_checks`, `audio_cache`, `events`, `ai_cache`, `remedial_log`.
Миграция `user_version=6`: v5→v6 — plan_json → v7 (completed не трогаем);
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
