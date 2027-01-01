# PROGRESS — flow v7 (canonical route + substantial dialogues + coherence pass)

Обновлено: 2027-01-01. Режим: полная автономия (пользователь спит). Коммит после
каждого блока; в конце финальный коммит + push. VPS и .env не трогаем.

## Инварианты (не нарушать)

- node:sqlite DatabaseSync (НЕ better-sqlite3); grammY; per-user очередь + state_version.
- SRS-математика: ошибка → due+24ч/interval=1/streak=0; верно → ×2 до 16; архив
  interval≥16 && streak≥4; answers_log.
- Два различимых голоса (edge XiaoxiaoNeural A / YunxiNeural B); темп-по-кнопке
  (никаких автопереходов после аудио); секреты не в git; все числа уроков/слов в
  коде и доках выводятся из данных; completed-прогресс существующих пользователей
  сохранить.

## Чек-лист блоков v7

- [x] Блок 1. Единый маршрут и цель: убрать GOAL_ORDER + AI-reordering тем;
      канонический порядок = порядок MICRO (база 1–4 первая); plan_json v7
      {version:7, order, skips, pacing{lessons_per_day, review_density},
      goal_pack, rationale, source:"canonical"}; /plan — маршрут; /plan <текст> —
      только pacing/skips/bonus-pack (детерминированно, без AI-reordering);
      миграция БД v5→v6 (plan_json → v7, completed не трогаем); ОДИН
      канонический диалог на урок (схема {situation, dialogue, gist, stage1, si,
      notice}) — убрать 4 варианта целей из CONTENT/build/content.ts/bot.ts/
      validate/tts; keyOfDialogue без goal (48 трек, старые 192 — сироты,
      tts-очистка); цель = flavor (роль партнёра в SELF + строка-фрейм в
      WARMUP/SELF); data/bot/goal_packs.ts (цель × тема 5–15, 3–5 слов, дизъюнкт
      с curriculum); карточка «🎁 Бонус под твою цель» после SUMMARY (🔊 +
      «➕ В мои слова» → srs_items source="bonus"); i+1 = канонический префикс +
      слова урока.
- [x] Блок 2. Переписать ВСЕ 48 диалогов (substantial): арк opening →
      information-gap → реакция → micro-исход; длина по третям (5–7 / 7–9 /
      9–12); ≥1 уточняющий вопрос + ответ следующей репликой; ≥1 живая реакция;
      ответ с новым контентным словом; финал = исход; без echo-pairs /
      вопросов-без-ответа / противоречий / параллелизма; ситуация = цели обеих
      сторон (1–2 строки); все слова урока в диалоге, якоря пересчитаны, ≥1
      рециклинг; comprehension/SI/builder/drill от нового диалога; TTS (оба
      голоса, duration, целый диалог).
- [x] Блок 3. Coherence: 3.1 stage 1 = аудио-задача «Сколько раз прозвучит X?»
      (3 числовых опции, детерминированно, верное не выводится из situation) +
      stage 2 как сейчас с escape; 3.2 DRILL: prompt_ru = русская цель шага
      (уникальна, ≠ builder), фидбек = вердикт + фраза + RU перевод, без
      метаязыка, ошибка → минимальный контраст; 3.3 SELF: ход 2 = вопрос бота,
      где естественно отрицание (polarity рус. задачи = скелет), согласованные
      реакции (без 谢谢 на утверждение; 很好!/哦!/真巧!), recast «Почти!
      Правильно: … — перевод. причина» + recast естественно в следующей реплике;
      3.4 SI-фидбек объясняет target_form; 3.5 WORDS: ≥1 закрытая аудио-задача,
      open-book ≤1, фидбек «✅ Верно: 家 (jiā) — семья. В диалоге: …» без
      «слово урока»; 3.6 copy.ts: убрать «Собери: Собери:», WARMUP «сможешь
      сказать: «…»», SUMMARY «🔥 N дн. подряд», noticing без вложенных кавычек,
      любой фидбек с ZH содержит RU перевод, формулы-метаязык вне вопросов;
      3.7 WARMUP P1 due SRS (любой урок) / P2 предыдущий урок (канонический
      порядок) / P3 мягкий preview без провала; assumed со 2-го урока,
      uncomplete assumed только после ≥1 нового completed.
- [x] Блок 4. Валидатор (scripts/validate.ts): 4.1 i+1 канонический префикс;
      4.2 substantiality (длины по третям, уточняющий Q+ответ рядом, живая
      реакция, ответ с новым словом, исход); 4.3 запреты 2.4 как проверки;
      4.4 stage 1 (верное не из situation + аудио есть); 4.5 drill prompt_ru,
      ролевая polarity/reactions blacklist, SI target_form, words аудио-задача,
      фидбек ZH→RU, copyright-blacklists; 4.6 packs (∩curriculum=∅, аудио в
      манифесте); 4.7 адаптация старых проверок под ОДИН диалог. Итог: 0 ошибок,
      сводка здесь.
- [x] Блок 5. Аудит всех уроков (батчи 5–10): рубрика (substantiality,
      naturalness, coherence, situation-acts, task variety, roleplay
      personalization, distractors, idiomatic translations, budget) →
      docs/AUDIT.md (урок|severity|проблема|фикс); blocker/major чиним сразу,
      validate 0, TTS по хэшу, коммит. — блок 5a (L05a–L10d, 21 урок): blocker 7,
      major 29, minor 9, info 7 — все blocker/major исправлены.
- [x] Блок 6. Доки: METHODOLOGY (canonical route, substantial-dialogue spec,
      goal=flavor+packs+pacing), USER_FLOW, PILOT (FULL рендеры 2 уроков: 7
      шагов + bonus-pack + ролевая оба хода), README (/plan /tones /help /reset
      /notifications, packs, canonical route), PROGRESS; docs/FINAL_REPORT.md
      (результаты по блокам, найдено/исправлено, minor/отложено + 8 live-test
      пунктов). Финальный коммит + push origin main.

## Журнал решений v7

- **Контент-схема v7** (src/data/bot/goals/*.json → lessons_content.ts):
  `{"L01a": {situation, dialogue:[{s,zh,ru}], gist:{q_ru,options_ru[3],
  correct_index}, stage1:{word, q_ru, options[3] цифрами, correct_index},
  si:{stimulus_zh,options_ru[3],correct_index,target_form,why_ru},
  notice:[3]}}` — без обёртки `goals`. gist = вопрос стадии 2 (после ответа на
  stage1); stage1 = задача-подсчёт «Сколько раз прозвучит «X»?» (X — слово урока
  с ≥1 вхождением; опции {c-1, c, c+1}, порядок — по хэшу).
- **plan_json v7**: `{version:7, order:[48 id канонически], skips:[],
  pacing:{lessons_per_day:1|2, review_density:"normal"|"high"}, goal_pack:null|
  number(parent), packs_shown:number[], rationale, source:"canonical"}`.
  Следующий урок = канонический order за вычетом completed и skips (на лету).
  Миграция v5→v6 переписывает plan_json всех пользователей (progress не трогаем).
- **/plan <текст>** — детерминированный парсер: «двое/быстрее/2 урока» →
  lessons_per_day=2; «медленнее» → 1; «больше повторений» → review_density=high;
  «пропусти <тема>/N» → skips (уроки темы); «бонус <тема>/N» → goal_pack=parent.
  Грамматический порядок НЕ меняется. Ничего не распознано → план не меняется.
- **Цель = flavor**: `GOAL_ROLE` (content.ts) — роль партнёра в SELF
  (work→коллега, travel→портье, study→однокурсник, self→друг) + `GOAL_FRAME` —
  одна строка-фрейм в WARMUP/SELF. Всё остальное (диалоги, задания) идентично.
- **Bonus packs**: src/data/bot/goal_packs.ts — 4 цели × 11 тем (5–15), 3–5 слов
  [zh,py,ru] вне curriculum; карточка после SUMMARY урока темы N: список слов с
  🔊 и «➕ В мои слова» (srs_items source="bonus", due+24ч); packs_shown в
  plan_json v7; не входят в i+1, не обязательны; «➕» опционально попадает в
  /errors (due). Аудио — tts.ts (kind "pack"), манифест пополняется.
- **i+1 v7**: `canonicalAllowed(id)` = слова MICRO до id (канонический
  префикс); allowed = префикс + слова урока. Заменяет commonAllowed
  (пересечение по 4 целям). orderParentsFeasible/planRespectsHorizon —
  goal-независимые (один диалог).
- **TEXT flow v7**: s1 = situation + аудио + stage1-подсчёт (a:TC:<opt>, 🔁,
  🙈 escape→s2) → s2: gist (a:TG) → текст+RU → detail (dq) без перевода, msg с
  переводом удаляется. Кнопки/коллекшены сохранены (state_version).

---
# PROGRESS — flow v5+v6 (история, завершён)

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

## HANDOVER (состояние на 2027-01-01, после Блоков 1–3)

**Коммит Блока 1: `ff4b1e5` (main).** `.env`/VPS не тронуты.

**Блок 2 (48 канонических диалогов) — завершён:**
- Перезаписаны все 48 диалогов в `src/data/bot/goals/batch1..5.json`
  (10/10/11/10/7), `lessons_content.ts` перегенерирован
  (`npm run content:build`, 48 уроков).
- Эвристика 4.2 «живая реакция» решена вариантом (b): в
  `scripts/validate.ts` добавлен `isReactLine` — короткая (≤8 знаков,
  ≤4 CJK) восклицательная реплика, целиком из слов i+1-горизонта, с
  оценочным корнем (好/很好/好的/太好了/真的/对/可以). Междометия в курс
  НЕ добавлялись (горизонт ранних тем слишком мал).
- Убраны все 4.1/4.2/4.4/7.8/7.14: i+1-горизонт (朋友/学生/个/在/面/首/本/
  多/还是/没/来 вне горизонта — реплики переписаны), длина по третям,
  stage1-подсчёты (L03b 朋友=4, L10a 买=2, L10c 这个=4, L11c 猫=6,
  L14a 飞机=3), FAM-blacklist (L04a «你有家吗»), длина реплик (L09c).
  L02c: имена через эллипсис («我叫…», «她是…») — без новых иероглифов.
- TTS перегенерирован: `npm run tts` DONE total=927 ok=401 skip=526
  fail=0 orphans=301 (edge-tts: А=Xiaoxiao, Б=Yunxi, rate -10%,
  манифест v3; все 821 ошибка 7.17 закрыты).

**Блок 3 (75×[4.5] в SELF/WORDS-сборщиках) — завершён:**
- 45× «спасибо»-реакция на утверждение (SELF ход1): `buildSelfV5` (content.ts) —
  реакция хода 1 теперь условная: утверждение (без ?/？/吗/呢/吧 в a_zh) →
  «很好！» (Отлично!), вопрос → «好！谢谢！». 谢谢 на ход1 остаётся только на вопрос.
- 4× ход 2 не отрицание/вопрос: в SELF_OVERRIDES добавлены `a2_zh`/`a2_ru`
  (приоритет над цепочкой negVariant/questionVariant) — L01a «你好吗»,
  L01b «你认识吗», L02c «你很高兴吗», L03c «你是老师吗», L06b «你打电话吗».
- 26× в WORDS нет аудио-задачи: `wordTasks` (options.ts) — после ротации
  форматов, если аудио-задачи нет, последнее задание заменяется на audio_zh
  (audioText = слово; аудио у слов всегда есть, TTS kind "word").
- `docs/PILOT.md`, `docs/SCHEMA_example.json` перегенерированы
  (`npm run docs:gen`) — PILOT дополнительно догнал контент Блока 2.

**Зелёное:** `npm run typecheck` 0; `npm run content:build` 48;
`npm run validate` — 0 ошибок («VALIDATE OK: уроков 48, слов 301»);
`npm run smoke` OK; TTS 0 fail (манифест v3, 927 файлов).
**Блок 5 (аудит L05a–L10d, 21 урок) — завершён:**
- 3 параллельных аудит-агента (L05a–L06c, L07a–L08c, L08d–L10d) по рубрике;
  все находки сверялись с исходным JSON до применения (диалоги, CJK-счёты,
  stage1-подсчёты, i+1-горизонт, SELF-дампы через tsx).
- Итог: **blocker 7, major 29, minor 9, info 7** — все blocker/major
  исправлены (таблица в docs/AUDIT.md). Ключевые: L10c stage1-ложное срабатывание
  (подстрока «这个小» засчитывалось как 这个 → стр. 10 «它小吗?», настоящий
  счёт = 4); L08d противоречие «是» при Б в больнице; L07a учебная
  последовательность времени → переписан (7 строк); 11 gist-дистракторов-дуд
  «Про работу/погоду» → правдоподобные (темы 7–10).
- **Системный код-дефект, найденный аудитом**: `buildSelfV5` ветка `neg` ставит
  `a2ru = a_ru` — отрицательный ход 2 SELF наследовал утвердительный RU
  перевод (recast «我不在这里! / А, Я здесь!»). 34 урока curriculum закрыты
  SELF_OVERRIDES с явным `a2_ru` (+ 2 вопрос-формы L07d/L09b, +3 расширения
  L01c/L04b/L10b). Корневая переработка кода — отложена (паттерн оверрайдов
  валидируется 7.13).
- `buildAccepts`: guard на замену «两» после «第»/«星期» («第两个», «今天星期两»).
- TTS по хэшу: −28 сирот, +26 новых/изменённых → **итого 925 файлов**, fail 0.
- Зелёное после аудита: content:build 48, typecheck 0, validate 0
  («VALIDATE OK: уроков 48, слов 301»), smoke OK.

**Блок 6 (доки + финал) — завершён:**
- Доки синхронизированы с v7: METHODOLOGY (canonical route, substantial-dialogue
  spec, goal=flavor+packs+pacing), USER_FLOW, PILOT (FULL рендеры 2 уроков:
  7 шагов + bonus-pack + ролевая оба хода, перегенерация docs:gen), README
  (/plan /tones /help /reset /notifications, packs, canonical route),
  ARCHITECTURE, MIGRATION.
- docs/FINAL_REPORT.md переписан под v7: результаты по блокам 1–6, найдено/
  исправлено (по AUDIT.md: 7/29/9/7), minor/отложено (11 позиций), 8
  live-test пунктов.
- **Зелёное на финале:** content:build 48, typecheck 0, validate 0, smoke OK,
  tts total=925 fail=0, docs:gen.
**Дальше:** flow v7 завершён (Блоки 1–6). Деплой на VPS — отдельный workflow
(см. память: server_deployment), по явному запросу.