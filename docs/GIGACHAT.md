<!-- docs/GIGACHAT.md (ЗАМЕНИТЬ целиком) -->
# Интеграция GigaChat (напрямую, без прокси)

Бот ходит в GigaChat сам. Прокси нет. Клиент: `src/gigachat.ts` (Node ≥ 18, глобальный fetch). Оркестрация ДЗ: `src/homework.ts`.

## Credentials
1. developers.sber.ru → проект → подключить GigaChat API → Client ID + Client Secret.
2. `GIGACHAT_CREDENTIALS` = base64("ClientID:ClientSecret") (клиент закодирует сам, если передать с ":").
3. `GIGACHAT_SCOPE`: GIGACHAT_API_PERS (физлицо) / CORP / B2B.
4. `GIGACHAT_MODEL`: GigaChat (или Plus/Pro/Max).
5. `GIGACHAT_API_URL`: **https://api.giga.chat/v1** (рабочий базовый URL; старые варианты giga.chat/api/v1 и gigachat.devices.sberbank.ru НЕ использовать).
6. TLS: сертификат Сбера не в доверенных Node → `GIGACHAT_INSECURE_TLS=1` (MVP). В проде — Russian Trusted CA.

## OAuth
POST https://ngw.devices.sberbank.ru:9443/api/v2/oauth
Headers: Authorization: Basic <key>, RqUID: <uuid>, Content-Type: application/x-www-form-urlencoded.
Body: scope=<scope>. Ответ: access_token (~30 мин), expires_at. Кэш токена, обновление за 60с; при 401 — принудительно.

## Chat
POST {GIGACHAT_API_URL}/chat/completions
Headers: Authorization: Bearer <token>.
Body: { model, messages, temperature:0.2, max_tokens:700, stream:false, functions:[check_homework], function_call:{name:"check_homework"} }.
Ответ: choices[0].message.function_call.arguments (объект ИЛИ строка) → парсим; fallback — JSON из message.content.

## Function schema (жёсткая)
check_homework → { comment, corrected_zh, corrected_py, error_word_ids[], error_grammar_ids[], severity: none|minor|critical, score: 0..1 }.
error_*_ids фильтруются клиентом по allowed (чужие ID отбрасываются). Стиль Вики — только в comment.

## Системный промпт
См. VIKA_SYSTEM в src/gigachat.ts. Только слова/конструкции из allowed; пиньинь без тонов валиден; не строгая; 1–2 главных ошибки; JSON только через function_call; без markdown/эмодзи вне comment.

## User content
{ task_ru:[...], student_answer:"...", allowed:{ words:[{id,zh,py,ru}], grammar:[{id,zh,formula}] } }
allowed = curriculum.allowedUpTo(микро-урок). Не весь словарь.

## Надёжность
Ретраи 2 (1s/3s) на сеть/5xx; 401 → новый токен; при недоступности — graceful «проверю позже», бот не падает. Кэш идентичных (task+answer) 24ч.

## Лимиты
Free ≤3 проверок/сутки (homework.canCheck/consume, сброс по дате); Pro безлимит. В проде счётчик в БД.

## Запреты
Свободного чата нет; новых иероглифов нет; придирок к тонам нет; JSON только через function_call; стиль Вики только в comment.