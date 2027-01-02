# MIGRATION — схема БД v7 и переразбиение 71 → 49 → 48 → 51 микроуроков

## v7 (актуальная)

`PRAGMA user_version = 7`. Миграция v6→v7 выполняется при старте (`src/db.ts`),
идемпотентно:
- `users.plan_json` переписывается в **план v8** (flow v8): `{version:8,
  order: [51 id в порядке MICRO], modes: {microId: "full"|"fast"} (все full),
  skips, pacing{lessons_per_day, review_density}, goal_pack, packs_shown,
  rationale, source:"canonical"}`. order пополняется до 51 микро (гарантия
  покрытия), modes инициализируются full, чужие skips отбрасываются,
  pacing/goal_pack/packs_shown сохраняются; битый план пересоберётся на лету.
- Режимы (fast) назначаются только placement-тестом (`provenMicros`), не
  миграцией.
- `progress`, `completed`, SRS и `answers_log` НЕ трогаются; схемы таблиц не
  менялись.

## v6 (история)

`PRAGMA user_version = 6`. Миграция v5→v6 выполняется при старте (`src/db.ts`),
идемпотентно:
- `users.plan_json` переписывается в **план v7** (flow v7, единый канонический
  маршрут): `{version:7, order: [48 id в порядке MICRO], skips, pacing{
  lessons_per_day, review_density}, goal_pack, packs_shown, rationale,
  source:"canonical"}`. Пacing/goal_pack/packs_shown сохраняются из старого
  плана; битый план пересоберётся на лету (getPlan → null → канонический).
- `progress`, `completed`, SRS и `answers_log` НЕ трогаются.
- Схемы таблиц не менялись (новые поля `users`/таблицы появились в v5).

## v5 (история)

`PRAGMA user_version = 5`. Миграция выполняется при старте (`src/db.ts`),
идемпотентно: `CREATE TABLE IF NOT EXISTS`, затем `ALTER TABLE ADD COLUMN`.

Новые поля `users`: `plan_json TEXT`, `profile_json TEXT`,
`placement_json TEXT`, `assumed_ready INTEGER DEFAULT 1`.
Новые таблицы: `ai_cache(key PK, prompt_hash, response, created_at)`,
`remedial_log(id PK, tg_id, rule_id, ts)`.

Миграция v4→v5:
- `progress.micro_id = 'L15b'` → `'L15a'` (уроки объединены: L15a = правило 也,
  和 — сжатая заметка; 48 микроуроков);
- `users.micro_id = 'L15b'` → `'L15a'`;
- `srs_items` grammar `g15a1` → `g15b1`;
- `users.assumed_ready` добавляется со значением по умолчанию 1; для
  пользователей, прошедших placement, бот выставляет 0 при засеве `assumed`
  (assumed-элементы не проверяются на первом уроке и до первого нового урока).

Полное пересоздание БД не требуется: прогресс, SRS и `answers_log` сохраняются.

## v4 (история)

`user_version = 4`: поля `users` (`picks`, `state_version`, `streak`,
`last_active_date`, `reminders`, `tz_offset`, `tones_weak`, `layout_shown`,
`plan_date`, `last_reminder_date`), `srs_items.source`, `events`; маппинг
71→49 (`src/migrate.ts`, many-to-many).

## Переразбиение curriculum

- Было 71 микроурок → 49 (v4) → **48 (v5)**: 15 тем, 301 слово, ровно 1 правило
  на микроурок.
- `L01d` разделён: `吗` → L01b, `吧` → L01c (в v5 `吗` перенесён в L01a для
  drill-трансформации первого урока; L01b учит 不/对不起/没关系/没事/认识).
- Добавлены правила: `g02b2` 很, `g04b3` 两, `g08c1` 这边/那边, `g10c1`
  указатели.
- `L15a`/`L15b` объединены в `L15a` (правило `g15b1` 也, 和 — сжатая заметка).
- Слова ребалансированы до 5–8 контентных слов на микроурок (переносы: 您→L01c,
  认识→L01b, 同学/女士→L03c, 口/几→L04a, 天→L12b, 中午→L07b, 外边→L12a,
  牛奶/面包/包子/菜/饺子/早饭→L14, 水果/东西→L15a и др.).
- В flow v7 `GOAL_ORDER` и AI-reordering тем убраны: порядок тем канонический
  (база 1–4 первой, далее порядок MICRO); `/plan <текст>` меняет только
  pacing/skips/bonus-pack (детерминированный парсер).
