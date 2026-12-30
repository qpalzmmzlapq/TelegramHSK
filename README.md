# TelegramHSK — Вика, ИИ-репетитор по китайскому (HSK 1, 3.0)

## Запуск
1. @BotFather -> /newbot -> скопируй токен.
2. developers.sber.ru -> проект GigaChat -> Client ID + Client Secret -> base64("ID:Secret").
3. cp .env.example .env и впиши BOT_TOKEN, GIGACHAT_CREDENTIALS.
4. npm i
5. npm run dev

Бот стартует даже без GigaChat-ключей (ДЗ тогда — вежливая заглушка).
src/bot.ts сейчас — рабочий каркас; агент заменит его полной FSM-версией.
