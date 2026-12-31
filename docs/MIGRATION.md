# MIGRATION — схема БД v4 и переразбиение 71 → 49 микроуроков

## Схема

`PRAGMA user_version` = 4. Миграция выполняется при старте (`src/db.ts`),
идемпотентно: `CREATE TABLE IF NOT EXISTS`, затем `ALTER TABLE ADD COLUMN`
для недостающих полей.

Новые поля `users`: `picks TEXT DEFAULT '{}'`, `state_version INTEGER DEFAULT 0`,
`streak INTEGER DEFAULT 0`, `last_active_date TEXT`, `reminders INTEGER DEFAULT 1`,
`tz_offset INTEGER DEFAULT 3`, `tones_weak INTEGER DEFAULT 0`,
`layout_shown INTEGER DEFAULT 0`, `plan_date TEXT`, `last_reminder_date TEXT`.
Новое поле `srs_items.source TEXT DEFAULT 'lesson'` (`lesson` | `assumed`).
Новая таблица `events(id, tg_id, name, ts)`.
Полное пересоздание БД не потребовалось — прогресс тестировщика переносится
маппингом ниже.

## Маппинг completed (старые 71 → новые 49)

Многие старые уроки без правила распределились по нескольким новым
(many-to-many): при миграции одна строка `progress` может превратиться в
несколько. Полная таблица — `src/migrate.ts` (`OLD_TO_NEW`). Примеры:

| старый | новый |
|---|---|
| L01a | L01a |
| L01b (对不起/没关系/没事) | L01b |
| L01c (再见/请/请问/喂) | L01c |
| L01d (吗 + 吧) | L01b + L01c |
| L02b (他们/她们/它们/你们/大家) | L02a |
| L02d (认识/高兴/很/也) | L02b |
| L03b (老师/学生/同学/朋友) | L03a + L03b |
| L04c (妹妹/儿子/女儿/孩子/小朋友) | L04b + L04e |
| L04f (九/十/百/千/半) | L04d + L04e |
| L09d (上课/下课/书/读书/读) | L09a + L09b |
| L10d (这个/那个/哪个/这些/那些) | L10c + L10d |
| L13e (包子/饺子/鸡蛋/菜) | L13b + L13c |
| … | см. `src/migrate.ts` |

`users.micro_id` переводится по первому элементу маппинга. Старые `state`
(`HOOK`, `PATTERN`, `DIALOGUE`, `THEORY`, `LISTENING`, `PRACTICE`, `HOMEWORK`)
бот безопасно переводит на `WARMUP` текущего урока (или первого
незавершённого) при `/start` или `/today`; `completed` не теряется.

## Переразбиение curriculum

- 49 микроуроков, 15 тем, ровно 1 правило на микроурок.
- `L01d` (2 правила) разделён: `g01b1 吗` → L01b, `g01b2 吧` → L01c.
- Добавлены правила: `g02b2` 很 (L02b), `g04b3` 两 (L04e), `g08c1` 这边/那边
  (L08c), `g10c1` указатели (L10d).
- `GOAL_ORDER.study` уточнён: `[5,6,7,8,9,11,10,12,13,14,15]` — чтобы
  `在`/`里` (тема 8) шли раньше темы 9.
- Все 301 слово распределены по микроурокам темы, ≤8 контентных слов на микро.
