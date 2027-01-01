# PROGRESS — flow v5+v6 (AI onboarding + dialogue-first + SI + roleplay + interleaving + staged listening)

Обновлено: 2027-01-01. Режим: полная автономия.

## Чек-лист блоков

- [x] Блок 0. План, ребаланс слов 5–8 контентных на микро (48 микроуроков:
      L15a+L15b объединены в L15a с правилом 也, 和 — сжатая заметка; `吗`
      перенесён в L01a для drill-трансформации первого урока).
- [x] Блок 1. ИИ-онбординг: свободный текст → профиль (GigaChat, 20с, retry,
      ai_cache, schema validation, injection guard) → адаптивный тест из банка
      (48 заданий, 7 адаптивных, кэш per user) → персональный план
      (users.plan_json) + /plan; fallback-путь при недоступности ИИ.
- [x] Блок 2. Методология v5: staged listening (gist→текст→detail, escape),
      WARMUP без жёсткого провала на 1-м уроке + assumed со 2-го урока/после
      нового урока, WORDS с ротацией форматов и 🧩-компонентами, NOTES noticing +
      1 продукция, SI (structured input) ≥1, DRILL 2 шага с interleaving и
      финальной трансформацией ≠ builder, SELF — мини-ролевая 2 хода с recast,
      без канонического ответа в вопросе, фидбек ≥8 шаблонов + строка «почему».
- [x] Блок 3. Перегенерация контента: 48 уроков × 4 цели — оригинальные диалоги
      (4–8 реплик, разные ситуации, без противоречий/параллелизма), gist/detail,
      si, noticing, drill; docs/SCHEMA_example.json, docs/PILOT.md.
- [x] Блок 4. Аудио v5: edge-tts (XiaoxiaoNeural женский / YunxiNeural мужской),
      темп ~0.9×, паузы 250 мс (тишина edge обрезается), целые диалоги (400 мс), fallback-цепочка с
      pitch-shift для Б при одном движке, манифест v3 (sha1, voice, engine,
      duration_ms), duration-валидация, 1554 файла.
- [x] Блок 5. Надёжность: единый GigaChat-клиент (20с/4с, 1 retry, ai_cache,
      schema, fallback, событие ai_fallback), picks в БД, bot.catch, SIGTERM,
      /errors пустой, legacy-состояния, миграция БД v5.
- [x] Блок 6. SRS/удержание/ремедиация: SRS-продукция, /errors с interleaving,
      streak, /today, напоминания, all_done, /help, /reset, /tones, /plan,
      авто-ремедиация после 3 ошибок по grammar ref за 7 дней (review-микро
      NOTES+SI+DRILL, event remedial_inserted), events/metrics, backup.sh.
- [x] Блок 7. Валидатор 7.1–7.19 (всё зелёное).
- [x] Блок 8. Аудит docs/AUDIT.md + фиксы blocker/major, TTS изменённого.
- [x] Финал: tsc 0, validate 0, smoke OK, docs (METHODOLOGY, USER_FLOW, PILOT,
      README, FINAL_REPORT), commit + push.

## Журнал решений

- **Среда**: локальный `.env` содержит GIGACHAT_CREDENTIALS, но OAuth локально
  отвечает 400 «Can't decode Authorization header» — живой ИИ локально не
  проверен; клиент `src/ai.ts` поддерживает инъекцию fetch, AI-онбординг и
  ai_cache проверены mock-тестами в `npm run smoke`; fallback-путь работает
  всегда. edge-tts 7.4.3 установлен и работает (XiaoxiaoNeural / YunxiNeural),
  пакетная генерация `scripts/edge_batch.py` (1362 ok / 0 fail).
- **Контент**: 192 диалога (48×4) — 5 батчей, 4 батча написаны субагентами по
  спецификации `docs/CONTENT_V5_TASK.md` с проверкой `.qwen/tmp/check_content.ts`,
  батч 2 (L04b–L06c) написан вручную после зависания агента; итоговая сборка
  `scripts/build_content.ts` → `src/data/bot/lessons_content.ts` (автогенерация).
- **Слова**: ребаланс до 5–8 контентных слов на микроурок (функциональные =
  частицы/суффикс + 没有); 48 микроуроков, 301 слово.
- **SELF-лестница**: L1–L4 детерминированные (`src/selfcheck.ts`), L5 ИИ через
  единый `ai.ts` (4с, ai_cache), L6 эталон + мягкий SRS; ролевая 2 хода с
  recast; ход 2 = отрицание → вопрос → альтернатива (без бессмысленных форм).
- **Drill**: 2 шага (slot → transform), безопасная подстановка местоимения/числа,
  трансформация (有↔没有, 是→不是, 不, 正在→没有, 了→вопрос, частица, вопросные
  заголовки), ручные overrides L01c/L03c/L06b/L12c.
- **Аудио-ключи**: `sha1("A\0"+text)` / `sha1("B\0"+text)` / `sha1("DLG\0"+id+"\0"+goal)`.
- **БД**: схема v5 — users.plan_json/profile_json/placement_json/assumed_ready,
  ai_cache, remedial_log; миграция v4→v5 (L15b→L15a, g15a1→g15b1).
- **GigaChat fallback**: при ошибке/таймауте/невалидном JSON — 1 retry, затем
  сначала `heuristicProfile(text)` (работа/путешествия/учёба/для себя + уровень),
  затем кнопки цели/уровня + банк; план — порядок тем цели; события
  `ai_fallback` и `onboarding_path:ai|heuristic|fallback`.

## Доп. фикс после деплоя: анализ свободного текста
- Жалоба: «не работает анализ опыта и целей» — `GIGACHAT_CREDENTIALS` локально
  декодируется в невалидный Authorization (OAuth 400), `parseProfile` возвращал
  null → онбординг уходил в кнопки.
- Исправлено: `src/ai.ts` пишет причину сбоя в лог (`[ai] oauth/chat ...`,
  без секретов); `validateProfile` терпимее к формату ответа (обёртки,
  синонимы уровня/цели); добавлен детерминированный `heuristicProfile(text)`
  (работа/путешествия/учёба/для себя + уровень по ключевым словам) — если ИИ
  недоступен, свободный текст всё равно анализируется и ведёт к плану
  (`onboarding_path:heuristic_*`), кнопки — только если текста совсем не
  разобрать. Smoke покрывает примеры из онбординга.

## Доп. фикс: ключ GigaChat обновлён, ИИ-план через порядок тем
- Новый `GIGACHAT_CREDENTIALS` проверен живьём: `parseProfile` → work/1,
  `composeTest` (ИИ + добор), `buildPlan` → source=ai с персональным порядком тем.
- `buildPlan` переведён на компактный ИИ-выбор порядка тем 5..15 + детерминированный
  подбор по i+1 (`orderParentsFeasible`: тема ставится, только если все её
  диалоги/общие поля токенизируются уже изученным + своими словами); при
  недоступности ИИ — fallback-порядок цели. Убран ложный цикл зависимостей от
  составных слов (这/个, 好/看).
- `heuristicProfile` остаётся страховкой, если ИИ недоступен/ответил невалидно.

## Актуализация документации (для других агентов)
- Все доки синхронизированы с текущим состоянием: 48 микроуроков / 301 слово /
  1554 mp3 / manifest v3, схема БД v5, ИИ-онбординг (AI + heuristic fallback),
  ИИ-план по темам 5..15 с i+1-проверкой, коммиты `007ea27` → `8ca0a07` →
  `073e7be`. Обновлены README, METHODOLOGY, USER_FLOW, ARCHITECTURE, FINAL_REPORT,
  AUDIT, AUDIT_30 (пометка «исторический»), MIGRATION, CONTENT_V5_TASK,
  .env.example, package.json (`content:build`, `docs:gen`); PILOT/SCHEMA
  перегенерированы `scripts/gen_docs.ts`.
