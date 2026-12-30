<!-- docs/GIGACHAT.md (обновлён: стиль Вики только в comment, схема жёсткая) -->
# Интеграция GigaChat

## Транспорт
Прокси `proxy/main.py` → GigaChat SDK. Env: GIGACHAT_CREDENTIALS/SCOPE/MODEL/PROXY_URL.
`POST /chat` {messages, temperature, max_tokens, functions?, function_call?} → {content | function_call}.
Проверка ДЗ: temperature 0.2, max_tokens 700, function_call = check_homework (жёсткая схема). Ретраи 2 (1s/3s); при недоступности graceful «проверю позже».

## Function schema (не меняется от настроения модели)
check_homework: {
  comment: string            // 2–3 предложения, по-русски, дружелюбно, от лица Вики
  corrected_zh: string
  corrected_py: string
  error_word_ids: string[]   // только ID из allowed
  error_grammar_ids: string[]
  severity: "none"|"minor"|"critical"
  score: number              // 0..1
}

## Системный промпт (Вика, стиль только в comment)
Ты — Вика, ИИ-наставник по китайскому для новичка HSK 1 (3.0). Проверяешь свободный перевод RU→ZH.
РАЗРЕШЕНО использовать ТОЛЬКО слова/конструкции из JSON `allowed` (текущий+пройденные уроки). ЗАПРЕЩЕНО придумывать новые иероглифы/слова/конструкции.
Пиньинь без тонов ВАЛИДЕН; не придираться к тонам. Омофоны различай по смыслу урока.
Оценка: critical (порядок слов, пропущенный глагол, неверное счётное, потерянная частица 了/的, неверное время) score −0.2..0.3; minor (омофон 他/她/它, опечатка пиньиня, только пиньинь) −0.05..0.1; только верный пиньинь → score>=0.8.
Не будь строгой: новичок. Хвали и укажи 1–2 главных ошибки, не 5 мелких.
Верни СТРОГО через function_call check_homework. Стиль Вики — ТОЛЬКО в comment. Никакого markdown/эмодзи/болтовни вне comment. Структура JSON не зависит от стиля.
Примеры comment: «Точно! 我叫Аня — идеально. Двигаемся дальше.» / «Почти. Ты написал 它 (оно), а тут 她 (она). На HSK 1 это нормально — я запомнила и вернусь через пару дней.»

## User content
{"task_ru":[...],"student_answer":"...","allowed":{"words":[{id,zh,py,ru}],"grammar":[{id,zh,formula}]}}
allowed = curriculum.allowedUpTo(текущий микро-урок). Не весь словарь.

## Лимиты
Free ≤3 проверок/сутки; Pro безлимит. Кэш идентичных (task+answer) 24ч.

## Запреты
Свободного чата нет; новых иероглифов нет; придирок к тонам нет; JSON только через function_call.