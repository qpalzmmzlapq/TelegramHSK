import "dotenv/config";
import { Bot, Keyboard } from "grammy";
import { BOT_PROFILE, BTN, vika } from "./data/bot/copy.js";

const token = process.env.BOT_TOKEN;
if (!token) { console.error("Нет BOT_TOKEN в .env"); process.exit(1); }

const bot = new Bot(token);
const menu = new Keyboard().text(BTN.today).text(BTN.progress).row().text(BTN.errors).resized();

bot.command("start", async (ctx) => {
  await ctx.reply(vika("start", {}, ctx.from!.id, ctx.message!.message_id), { reply_markup: menu });
});
bot.command("help", async (ctx) => {
  await ctx.reply("Команды: /today — урок, /progress — прогресс, /errors — повторение.");
});
bot.hears(BTN.today, async (ctx) => ctx.reply("Каркас: урок подключит агент (WARMUP → DIALOGUE → THEORY → PRACTICE → HOMEWORK)."));
bot.hears(BTN.progress, async (ctx) => ctx.reply("Каркас: прогресс подключит агент."));
bot.hears(BTN.errors, async (ctx) => ctx.reply("Каркас: SRS подключит агент."));
bot.on("message:text", async (ctx) => ctx.reply("Используй кнопки меню — свободный ввод только на шаге ДЗ."));

bot.start({ onStart: (i) => console.log(BOT_PROFILE.name + " запущен как @" + i.username) });
