# TelegramHSK — Вика, ИИ-репетитор по китайскому (HSK 1, 3.0)

Бот-репетитор по программе HSK 1 (3.0): **49 микроуроков** (15 тем, 301 слово),
диалог-первый урок по методологии HSK Standard Course (姜丽萍):
`WARMUP → TEXT → WORDS → NOTES → DRILL → SELF → SUMMARY` (~5 минут на урок).
Стек: Node.js 26 + TypeScript + grammY + встроенный `node:sqlite` (DatabaseSync).
Подробности: `docs/METHODOLOGY.md`, `docs/USER_FLOW.md`, `docs/PILOT.md`,
`docs/AUDIT.md`, `docs/FINAL_REPORT.md`, `docs/PROGRESS.md`.

## Запуск

1. @BotFather → `/newbot` → скопируй токен.
2. developers.sber.ru → проект GigaChat → Client ID + Client Secret →
   base64("ID:Secret") (нужно только для `/homework`-легаси и `AI_SELF=1`).
3. `cp .env.example .env` и впиши `BOT_TOKEN` (и при необходимости GigaChat-ключи).
4. `npm ci`
5. dev: `npm run dev` (tsx watch). Продакшен: `npm run build && npm start`
   (или pm2, см. «Логи»).

Бот стартует даже без GigaChat-ключей. Аудио предзаписано в `assets/audio/`
(темп 0.85×, паузы 200 мс, два голоса А/Б, целые диалоги с паузами 400 мс;
манифест `assets/audio/manifest.json`; регенерация: `npm run tts`).
В рантайме сетевой TTS не используется.

### Проверки без живого Telegram

```bash
npm run typecheck   # tsc --noEmit → 0
npm run validate    # все уроки × 4 цели + аудио-манифест/длительности → exit 0
npm run smoke       # миграция, SRS, SELF-лестница, picks, retention, аудио
npm run metrics     # DAU/WAU, активация, D1/D7, воронка (из таблицы events)
```

## Что умеет

- **Онбординг**: «с нуля» (тоны на слух: аудио+кнопки в одном сообщении,
  `🔁 Ещё раз`, 2 неудачи → «Продолжить, тона потренируем позже» + `/tones`,
  визуальный fallback после 2 сбоев аудио) или placement-тест 8 слов
  (≥6/8 → базовые уроки засчитаны, слова засеяны в SRS как `assumed`);
  выбор цели travel/work/study/self меняет порядок тем.
- **Урок**: 7 шагов (см. выше). Вопросы по диалогу — только после кнопки
  «✅ Прослушал(а) — к вопросам»; аудио слов — по кнопке; «🔁 Ещё раз» на каждом
  аудио-шаге. Правило — одно на микроурок, с якорной строкой диалога.
- **SRS**: ошибка → +24ч/interval=1/streak=0; верно → ×2 (1→2→4→8→16);
  архив interval≥16 && streak≥4; в warmup/errors — продукция (RU→ZH, builder)
  при interval≥4, иначе узнавание. `/errors` при пустом due: «Всё повторено ✅
  Следующее через ~Xч»; после 10 вопросов — «Ещё N».
- **SELF**: свободный ответ иероглифами или пиньинем, лестница L1–L6
  (нормализация/accepts → паттерн → пиньинь с показом иероглифов →
  неизвестное имя/город без штрафа → опциональный ИИ → эталон + мягкий SRS).
- **Надёжность**: per-user очередь сообщений, `users.state_version` в callback'ах
  (устаревшие кнопки отклоняются мягко), builder-picks в БД (переживают рестарт),
  глобальный `bot.catch`, graceful SIGTERM → `db.close`, legacy-состояния → WARMUP
  без потери `completed`.
- **Удержание**: streak 🔥, план дня `/today`, напоминания (тихие часы 22–09 по
  `tz_offset`, `last_active` 24–72ч, не чаще раза в день, `reminders=0` уважается,
  ≤20 msg/s), `all_done` + тизер HSK 2, `/reset` с подтверждением.
- **Команды**: `/start`, `/today`, `/progress`, `/errors`, `/goal`, `/tones`,
  `/notifications on|off`, `/reset`, `/help`.
- **AI_SELF** (опционально): `AI_SELF=1` + `GIGACHAT_CREDENTIALS`; таймаут 4с,
  строгий JSON `{"ok":bool,"hint_ru":≤120}`, ошибка/таймаут → статический путь;
  ИИ не может отменить L1–L4. `homework.ts` не изменялся.
- **События/метрики**: `events(tg_id, name, ts)` — `lesson_started`,
  `lesson_completed`, `self_submitted`, `srs_done`, `day_active`,
  `reminder_sent`, `ai_self_verdict:<ok|fallback|off>`; `npm run metrics`.

## Бэкапы БД

```bash
./scripts/backup.sh   # cp data/bot.db → backups/bot-YYYYMMDD-HHMMSS.db, хранит 7
```

Cron (ежедневно в 03:30):

```cron
30 3 * * * cd /root/TelegramHSK && ./scripts/backup.sh >> /var/log/vika-backup.log 2>&1
```

## Схема БД (v4)

`users` (+ `picks`, `state_version`, `streak`, `last_active_date`, `reminders`,
`tz_offset`, `tones_weak`, `layout_shown`, `plan_date`, `last_reminder_date`),
`progress`, `srs_items` (+ `source`: lesson|assumed), `answers_log`,
`homework_checks`, `audio_cache`, `events`. Миграция — `PRAGMA user_version=4`
+ `ALTER TABLE` + маппинг `completed` старой разбивки (см. `docs/MIGRATION.md`).

## Логи — памятка

### Что такое лог
Лог — построчный журнал: старт, команды, ошибки. На сервере это **единственный**
способ понять, что происходит. Формат: `<мгновенное сообщение>`; ошибки — стеком.

### Куда пишутся логи
| Запуск | Где лог | Нюанс |
|---|---|---|
| `npm start` в терминале | в терминале | закрыл вкладку — бот умер |
| `pm2 start dist/bot.js --name vika` | `~/.pm2/logs/vika-out.log` и `vika-error.log` | переживает выход из ssh |
| `nohup npm start >> bot.log 2>&1 &` | `bot.log` в проекте | переживает выход из ssh |

На сервере `guilty-bronze` бот живёт в `/root/TelegramHSK`.

### pm2
```bash
pm2 list
pm2 logs vika                # живой поток (Ctrl+C — выйти, бот не заденется)
pm2 logs vika --lines 200
pm2 logs vika --nostream
pm2 restart vika             # ОБЯЗАТЕЛЬНО после деплоя
pm2 stop vika && pm2 start vika
pm2 delete vika
pm2 flush vika
pm2 monit
```

### tail / grep / less
```bash
tail -f bot.log
tail -50 bot.log
grep -i "error" bot.log
grep -B5 "Error:" ~/.pm2/logs/vika-error.log | tail -40
less bot.log
```

### Что искать в логах Вики
- `запущен как @<имя>` — бот подключился (однажды, при старте).
- `FloodWait` / 429 — лимит Telegram (бот подождёт).
- `TypeError`, `Cannot read properties`, `Error:` + стек — баг в коде.
- `audio: missing local file` — нет mp3 (прогнать `npm run tts`).
- GigaChat `401`/`403` — плохие ключи; урок не ломается.
- `SQLITE_` — права на `data/` или повреждённая БД (см. бэкапы).

### Правила
1. После деплоя (`git pull && npm ci && npm run build`) — `pm2 restart vika`.
2. Не убивать процесс «в лоб» — только через pm2.
3. Состояние пользователей в БД — после рестарта продолжение с того же шага.
4. Логи растут — раз в пару недель `pm2 flush vika`.
5. «Молчит/глючит» — сначала `pm2 logs vika --lines 100`.
