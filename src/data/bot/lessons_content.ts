// src/data/bot/lessons_content.ts — контент упражнений для всех 30 микро-уроков.
// ЖЁСТКО: только лексика/грамматика из allowedUpTo(microId); пиньинь с тонами.
// Иероглифы вне базы запрещены (проверяет scripts/validate.ts).
import { MICRO } from "./curriculum.js";

export type Goal = "travel" | "work" | "study" | "self";
export const GOALS: Goal[] = ["travel", "work", "study", "self"];

export interface DialogueLine { speaker: string; zh: string; py: string; ru: string; }
export interface ListeningItem { audio_zh: string; py: string; options_ru: string[]; correct_index: number; }
export interface BuilderItem { prompt_ru: string; tokens: string[]; answer: string[]; g: string; }
export interface HomeworkItem { ru: string; expected_zh: string; expected_py: string; }
export interface GrammarEx { id: string; correct: string; wrong: string[]; }

export interface MicroContent {
  dialogue: Record<Goal, DialogueLine[]>;
  listening: ListeningItem[];
  builder: BuilderItem[];
  homework: HomeworkItem[];
  grammarEx: GrammarEx[];
}

export const CONTENT: Record<string, MicroContent> = {

  L01a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "喂！", py: "wéi!", ru: "Алло!" },
        { speaker: "Б", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "А", zh: "谢谢！", py: "xièxie!", ru: "Спасибо!" },
        { speaker: "Б", zh: "不客气。再见！", py: "bú kèqi. zàijiàn!", ru: "Не за что. До свидания!" },
      ],
      work: [
        { speaker: "А", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "Б", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "А", zh: "请！", py: "qǐng!", ru: "Пожалуйста, проходите!" },
        { speaker: "Б", zh: "谢谢。再见！", py: "xièxie. zàijiàn!", ru: "Спасибо. До свидания!" },
      ],
      study: [
        { speaker: "Б", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "А", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "А", zh: "谢谢！", py: "xièxie!", ru: "Спасибо!" },
        { speaker: "Б", zh: "不客气。再见！", py: "bú kèqi. zàijiàn!", ru: "Не за что. До свидания!" },
      ],
      self: [
        { speaker: "А", zh: "喂，你好！", py: "wéi, nǐ hǎo!", ru: "Алло, привет!" },
        { speaker: "Б", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "А", zh: "请！", py: "qǐng!", ru: "Пожалуйста!" },
        { speaker: "Б", zh: "谢谢。再见！", py: "xièxie. zàijiàn!", ru: "Спасибо. До свидания!" },
      ],
    },
    listening: [
      { audio_zh: "你好", py: "nǐ hǎo", options_ru: ["Ты", "Привет", "Хорошо", "Алло"], correct_index: 1 },
      { audio_zh: "谢谢", py: "xièxie", options_ru: ["Пожалуйста", "Извини", "Спасибо", "Не за что"], correct_index: 2 },
      { audio_zh: "再见", py: "zàijiàn", options_ru: ["До свидания", "Привет", "Ничего страшного", "Алло"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "Расставь слова в порядке диалога: привет, спасибо, не за что, до свидания", tokens: ["再见", "你好", "不客气", "谢谢"], answer: ["你好", "谢谢", "不客气", "再见"], g: "g01a1" },
      { prompt_ru: "Сначала извинение, потом «ничего», потом «хорошо», потом «пожалуйста»", tokens: ["请", "对不起", "好", "没关系"], answer: ["对不起", "没关系", "好", "请"], g: "g01a1" },
      { prompt_ru: "Звонок: алло, привет, пожалуйста, до свидания", tokens: ["喂", "你好", "请", "再见"], answer: ["喂", "你好", "请", "再见"], g: "g01a1" },
    ],
    homework: [
      { ru: "Скажи «привет»", expected_zh: "你好", expected_py: "nǐ hǎo" },
      { ru: "Скажи «спасибо»", expected_zh: "谢谢", expected_py: "xièxie" },
      { ru: "Скажи «до свидания»", expected_zh: "再见", expected_py: "zàijiàn" },
    ],
    grammarEx: [
      { id: "g01a1", correct: "nǐ hǎo", wrong: ["ni hao", "nǐ hao", "ní hǎo"] },
    ],
  },

  L01b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "Привет, как дела?" },
        { speaker: "Б", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
        { speaker: "А", zh: "你不好吧？", py: "nǐ bù hǎo ba?", ru: "Ты что ли не хорошо?" },
        { speaker: "Б", zh: "不，好！", py: "bù, hǎo!", ru: "Нет, хорошо!" },
      ],
      work: [
        { speaker: "А", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "Как дела?" },
        { speaker: "Б", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
        { speaker: "А", zh: "好吧！", py: "hǎo ba!", ru: "Ладно!" },
        { speaker: "Б", zh: "好吧，谢谢！", py: "hǎo ba, xièxie!", ru: "Ладно, спасибо!" },
      ],
      study: [
        { speaker: "Б", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "Как дела?" },
        { speaker: "А", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
        { speaker: "Б", zh: "好吧。", py: "hǎo ba.", ru: "Ладно." },
        { speaker: "А", zh: "好吧，再见！", py: "hǎo ba, zàijiàn!", ru: "Ладно, до свидания!" },
      ],
      self: [
        { speaker: "А", zh: "喂，你好吗？", py: "wéi, nǐ hǎo ma?", ru: "Алло, как дела?" },
        { speaker: "Б", zh: "好，好，谢谢！", py: "hǎo, hǎo, xièxie!", ru: "Хорошо, хорошо, спасибо!" },
        { speaker: "А", zh: "不客气！", py: "bú kèqi!", ru: "Не за что!" },
        { speaker: "Б", zh: "再见吧！", py: "zàijiàn ba!", ru: "До свидания!" },
      ],
    },
    listening: [
      { audio_zh: "不客气", py: "bú kèqi", options_ru: ["Не за что", "Извини", "Ничего", "Нет"], correct_index: 0 },
      { audio_zh: "没关系", py: "méi guānxi", options_ru: ["Не за что", "Ничего страшного", "Извини", "Да"], correct_index: 1 },
      { audio_zh: "对不起", py: "duìbuqǐ", options_ru: ["Ничего", "Спасибо", "Нет", "Извини"], correct_index: 3 },
    ],
    builder: [
      { prompt_ru: "«Ты не хорошо?» — вопрос с 吗", tokens: ["不", "你", "好", "吗"], answer: ["你", "不", "好", "吗"], g: "g01b1" },
      { prompt_ru: "«Ты не хорошо, да?» — мягкое предположение с 吧", tokens: ["吧", "你", "好", "不"], answer: ["你", "不", "好", "吧"], g: "g01b2" },
      { prompt_ru: "«Хорошо, хорошо, ладно — спасибо!»", tokens: ["谢谢", "好", "吧", "好"], answer: ["好", "好", "吧", "谢谢"], g: "g01b2" },
    ],
    homework: [
      { ru: "Ты хорошо?", expected_zh: "你好吗", expected_py: "nǐ hǎo ma" },
      { ru: "Нет, хорошо.", expected_zh: "不，好", expected_py: "bù, hǎo" },
      { ru: "Ладно!", expected_zh: "好吧", expected_py: "hǎo ba" },
    ],
    grammarEx: [
      { id: "g01b1", correct: "你好吗", wrong: ["吗你好", "你好吗吗", "不你好吗"] },
      { id: "g01b2", correct: "好吧", wrong: ["吧好", "好吧吗", "好吧吧"] },
    ],
  },

  L02a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "大家好！", py: "dàjiā hǎo!", ru: "Всем привет!" },
        { speaker: "Б", zh: "你好，好！", py: "nǐ hǎo, hǎo!", ru: "Привет, хорошо!" },
        { speaker: "А", zh: "他好！", py: "tā hǎo!", ru: "Он тоже хорошо!" },
        { speaker: "Б", zh: "我们谢谢！", py: "wǒmen xièxie!", ru: "Мы благодарим!" },
      ],
      work: [
        { speaker: "А", zh: "你们好！", py: "nǐmen hǎo!", ru: "Привет, всем!" },
        { speaker: "Б", zh: "你好，我好！", py: "nǐ hǎo, wǒ hǎo!", ru: "Привет, я хорошо!" },
        { speaker: "А", zh: "他们好！", py: "tāmen hǎo!", ru: "Они хорошо!" },
        { speaker: "Б", zh: "谢谢，不客气！", py: "xièxie, bú kèqi!", ru: "Спасибо, не за что!" },
      ],
      study: [
        { speaker: "Б", zh: "大家好！", py: "dàjiā hǎo!", ru: "Всем привет!" },
        { speaker: "А", zh: "我们好！", py: "wǒmen hǎo!", ru: "Мы хорошо!" },
        { speaker: "Б", zh: "他好，她好！", py: "tā hǎo, tā hǎo!", ru: "Он хорошо, она хорошо!" },
        { speaker: "А", zh: "谢谢！", py: "xièxie!", ru: "Спасибо!" },
      ],
      self: [
        { speaker: "А", zh: "我好！", py: "wǒ hǎo!", ru: "Я хорошо!" },
        { speaker: "Б", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
        { speaker: "А", zh: "他们好！", py: "tāmen hǎo!", ru: "Они хорошо!" },
        { speaker: "Б", zh: "再见！", py: "zàijiàn!", ru: "До свидания!" },
      ],
    },
    listening: [
      { audio_zh: "我们", py: "wǒmen", options_ru: ["Они", "Мы", "Все", "Вы (мн.)"], correct_index: 1 },
      { audio_zh: "他们", py: "tāmen", options_ru: ["Мы", "Все", "Они", "Я"], correct_index: 2 },
      { audio_zh: "大家", py: "dàjiā", options_ru: ["Мы", "Ты", "Все", "Они"], correct_index: 2 },
    ],
    builder: [
      { prompt_ru: "«Вам всем привет! Мы хорошо!»", tokens: ["好", "你们", "好", "我们"], answer: ["你们", "好", "我们", "好"], g: "g02a1" },
      { prompt_ru: "«Они хорошо, она хорошо»", tokens: ["他们", "好", "她", "好"], answer: ["他们", "好", "她", "好"], g: "g02a1" },
      { prompt_ru: "«Мы: спасибо! — Не за что!»", tokens: ["我们", "谢谢", "不客气", "好"], answer: ["我们", "谢谢", "不客气", "好"], g: "g02a1" },
    ],
    homework: [
      { ru: "Всем привет!", expected_zh: "大家好", expected_py: "dàjiā hǎo" },
      { ru: "Мы хорошо.", expected_zh: "我们好", expected_py: "wǒmen hǎo" },
      { ru: "Они хорошо.", expected_zh: "他们好", expected_py: "tāmen hǎo" },
    ],
    grammarEx: [
      { id: "g02a1", correct: "大家好", wrong: ["们大家", "大家们", "我们好们"] },
    ],
  },

  L02b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你好，你叫什么名字？", py: "nǐ hǎo, nǐ jiào shénme míngzi?", ru: "Привет, как тебя зовут?" },
        { speaker: "Б", zh: "我叫Аня。", py: "wǒ jiào Ānìya.", ru: "Меня зовут Аня." },
        { speaker: "Б", zh: "你认识他吗？", py: "nǐ rènshi tā ma?", ru: "Ты его знаешь?" },
        { speaker: "А", zh: "认识，很高兴！", py: "rènshi, hěn gāoxìng!", ru: "Знаю, очень приятно!" },
      ],
      work: [
        { speaker: "А", zh: "你好，你很好吗？", py: "nǐ hǎo, nǐ hěn hǎo ma?", ru: "Привет, у тебя всё хорошо?" },
        { speaker: "Б", zh: "我很好，谢谢！", py: "wǒ hěn hǎo, xièxie!", ru: "Всё отлично, спасибо!" },
        { speaker: "Б", zh: "你认识我吗？", py: "nǐ rènshi wǒ ma?", ru: "Ты меня знаешь?" },
        { speaker: "А", zh: "认识！很高兴。", py: "rènshi! hěn gāoxìng.", ru: "Знаю! Очень приятно." },
      ],
      study: [
        { speaker: "А", zh: "你叫什么名字？", py: "nǐ jiào shénme míngzi?", ru: "Как тебя зовут?" },
        { speaker: "Б", zh: "我叫Лёша。", py: "wǒ jiào Liěsha.", ru: "Меня зовут Лёша." },
        { speaker: "Б", zh: "你认识她吗？", py: "nǐ rènshi tā ma?", ru: "Ты её знаешь?" },
        { speaker: "А", zh: "她认识我，也高兴！", py: "tā rènshi wǒ, yě gāoxìng!", ru: "Она меня знает, тоже рада!" },
      ],
      self: [
        { speaker: "Б", zh: "喂，你叫什么？", py: "wéi, nǐ jiào shénme?", ru: "Алло, как тебя зовут?" },
        { speaker: "А", zh: "我叫Ната。", py: "wǒ jiào Nàtā.", ru: "Меня зовут Ната." },
        { speaker: "Б", zh: "你认识他吗？", py: "nǐ rènshi tā ma?", ru: "Ты его знаешь?" },
        { speaker: "А", zh: "不认识。", py: "bù rènshi.", ru: "Не знаю." },
      ],
    },
    listening: [
      { audio_zh: "名字", py: "míngzi", options_ru: ["Кто", "Имя", "Знакомиться", "Радостный"], correct_index: 1 },
      { audio_zh: "认识", py: "rènshi", options_ru: ["Имя", "Знакомиться", "Что", "Радостный"], correct_index: 1 },
      { audio_zh: "什么", py: "shénme", options_ru: ["Кто", "Имя", "Что", "Знакомый"], correct_index: 2 },
    ],
    builder: [
      { prompt_ru: "«Очень приятно с тобой познакомиться»", tokens: ["很", "高兴", "认识", "你"], answer: ["很", "高兴", "认识", "你"], g: "g02b1" },
      { prompt_ru: "«Мы тоже его знаем»", tokens: ["我们", "也", "认识", "他"], answer: ["我们", "也", "认识", "他"], g: "g02b1" },
      { prompt_ru: "«Как тебя зовут?»", tokens: ["你", "叫", "什么", "名字"], answer: ["你", "叫", "什么", "名字"], g: "g02b1" },
    ],
    homework: [
      { ru: "Как тебя зовут?", expected_zh: "你叫什么名字", expected_py: "nǐ jiào shénme míngzi" },
      { ru: "Очень приятно с тобой познакомиться.", expected_zh: "很高兴认识你", expected_py: "hěn gāoxìng rènshi nǐ" },
      { ru: "Я её не знаю.", expected_zh: "我不认识她", expected_py: "wǒ bù rènshi tā" },
    ],
    grammarEx: [
      { id: "g02b1", correct: "很高兴认识你", wrong: ["认识很高兴你", "很认识你高兴", "高兴认识你很"] },
    ],
  },

  L03a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你是中国人吗？", py: "nǐ shì Zhōngguó rén ma?", ru: "Ты китаец?" },
        { speaker: "Б", zh: "是，我是中国人。", py: "shì, wǒ shì Zhōngguó rén.", ru: "Да, я китаец." },
        { speaker: "А", zh: "我是学生。", py: "wǒ shì xuésheng.", ru: "Я студент." },
        { speaker: "Б", zh: "好，朋友！", py: "hǎo, péngyou!", ru: "Хорошо, друг!" },
      ],
      work: [
        { speaker: "А", zh: "您是谁？", py: "nín shì shéi?", ru: "Кто вы?" },
        { speaker: "Б", zh: "我是老师。", py: "wǒ shì lǎoshī.", ru: "Я учитель." },
        { speaker: "А", zh: "她是女士吗？", py: "tā shì nǚshì ma?", ru: "Она что, госпожа?" },
        { speaker: "Б", zh: "是，是。", py: "shì, shì.", ru: "Да, именно." },
      ],
      study: [
        { speaker: "А", zh: "你是老师吗？", py: "nǐ shì lǎoshī ma?", ru: "Ты учитель?" },
        { speaker: "Б", zh: "不是，我是学生。", py: "bù shì, wǒ shì xuésheng.", ru: "Нет, я студент." },
        { speaker: "А", zh: "你也是学生吗？", py: "nǐ yě shì xuésheng ma?", ru: "Ты тоже студент?" },
        { speaker: "Б", zh: "是，我们是同学！", py: "shì, wǒmen shì tóngxué!", ru: "Да, мы одноклассники!" },
      ],
      self: [
        { speaker: "А", zh: "她是学生吗？", py: "tā shì xuésheng ma?", ru: "Она студентка?" },
        { speaker: "Б", zh: "是，她是学生。", py: "shì, tā shì xuésheng.", ru: "Да, она студентка." },
        { speaker: "А", zh: "他是谁？", py: "tā shì shéi?", ru: "А он кто?" },
        { speaker: "Б", zh: "他是老师！", py: "tā shì lǎoshī!", ru: "Он учитель!" },
      ],
    },
    listening: [
      { audio_zh: "是", py: "shì", options_ru: ["Быть/являться", "Страна", "Китай", "Человек"], correct_index: 0 },
      { audio_zh: "老师", py: "lǎoshī", options_ru: ["Учитель", "Студент", "Одноклассник", "Друг"], correct_index: 0 },
      { audio_zh: "朋友", py: "péngyou", options_ru: ["Друг", "Учитель", "Страна", "Господин"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Я не студент»", tokens: ["我", "不", "是", "学生"], answer: ["我", "不", "是", "学生"], g: "g03a1" },
      { prompt_ru: "«Ты мой друг»", tokens: ["你", "是", "我", "朋友"], answer: ["你", "是", "我", "朋友"], g: "g03a1" },
      { prompt_ru: "«Она — китайская студентка»", tokens: ["她", "是", "中国", "学生"], answer: ["她", "是", "中国", "学生"], g: "g03a1" },
    ],
    homework: [
      { ru: "Я студент.", expected_zh: "我是学生", expected_py: "wǒ shì xuésheng" },
      { ru: "Он учитель.", expected_zh: "他是老师", expected_py: "tā shì lǎoshī" },
      { ru: "Ты китаец?", expected_zh: "你是中国人吗", expected_py: "nǐ shì Zhōngguó rén ma" },
    ],
    grammarEx: [
      { id: "g03a1", correct: "我是老师", wrong: ["是我老师", "老师我是", "我是老师是"] },
    ],
  },

  L03b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你的名字是什么？", py: "nǐ de míngzi shì shénme?", ru: "Как тебя зовут?" },
        { speaker: "Б", zh: "我叫Алекс。", py: "wǒ jiào Àilǎxsī.", ru: "Меня зовут Алекс." },
        { speaker: "А", zh: "他是你的朋友吗？", py: "tā shì nǐ de péngyou ma?", ru: "Он твой друг?" },
        { speaker: "Б", zh: "不是，他是我的同学。", py: "bù shì, tā shì wǒ de tóngxué.", ru: "Нет, он мой одноклассник." },
      ],
      work: [
        { speaker: "А", zh: "你的名字是什么？", py: "nǐ de míngzi shì shénme?", ru: "Как тебя зовут?" },
        { speaker: "Б", zh: "我是学生。", py: "wǒ shì xuésheng.", ru: "Я студент." },
        { speaker: "А", zh: "他是你的朋友吗？", py: "tā shì nǐ de péngyou ma?", ru: "Он твой друг?" },
        { speaker: "Б", zh: "是，他是我的朋友。", py: "shì, tā shì wǒ de péngyou.", ru: "Да, он мой друг." },
      ],
      study: [
        { speaker: "А", zh: "你的老师是谁？", py: "nǐ de lǎoshī shì shéi?", ru: "Кто твой учитель?" },
        { speaker: "Б", zh: "我的老师是她。", py: "wǒ de lǎoshī shì tā.", ru: "Мой учитель — она." },
        { speaker: "А", zh: "你的同学是谁？", py: "nǐ de tóngxué shì shéi?", ru: "Кто твой одноклассник?" },
        { speaker: "Б", zh: "他们是我的同学。", py: "tāmen shì wǒ de tóngxué.", ru: "Они мои одноклассники." },
      ],
      self: [
        { speaker: "А", zh: "你的朋友是谁？", py: "nǐ de péngyou shì shéi?", ru: "Кто твой друг?" },
        { speaker: "Б", zh: "她是我的朋友，她是我的同学。", py: "tā shì wǒ de péngyou, tā shì wǒ de tóngxué.", ru: "Она мой друг, она моя одноклассница." },
        { speaker: "А", zh: "你的名字是什么？", py: "nǐ de míngzi shì shénme?", ru: "Как тебя зовут?" },
        { speaker: "Б", zh: "我是老师。", py: "wǒ shì lǎoshī.", ru: "Я учитель." },
      ],
    },
    listening: [
      { audio_zh: "的", py: "de", options_ru: ["Частица принадлежности", "Где", "Какой", "Кто"], correct_index: 0 },
      { audio_zh: "哪里", py: "nǎlǐ", options_ru: ["Где", "Какой", "Кто", "Имя"], correct_index: 0 },
      { audio_zh: "哪儿", py: "nǎr", options_ru: ["Где (разг.)", "Где", "Что", "Хорошо"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Как тебя зовут?»", tokens: ["你", "的", "名字", "是", "什么"], answer: ["你", "的", "名字", "是", "什么"], g: "g03b1" },
      { prompt_ru: "«Он твой друг?»", tokens: ["他", "是", "你", "的", "朋友", "吗"], answer: ["他", "是", "你", "的", "朋友", "吗"], g: "g03b2" },
      { prompt_ru: "«Мой учитель — она»", tokens: ["我", "的", "老师", "是", "她"], answer: ["我", "的", "老师", "是", "她"], g: "g03b1" },
    ],
    homework: [
      { ru: "Как тебя зовут?", expected_zh: "你的名字是什么", expected_py: "nǐ de míngzi shì shénme" },
      { ru: "Она твой друг?", expected_zh: "她是你的朋友吗", expected_py: "tā shì nǐ de péngyou ma" },
      { ru: "Где (ты)?", expected_zh: "哪里", expected_py: "nǎlǐ" },
    ],
    grammarEx: [
      { id: "g03b1", correct: "我的老师", wrong: ["老师我的", "我的的老师", "老师我的老师"] },
      { id: "g03b2", correct: "他是我的朋友吗", wrong: ["吗他是我的朋友", "他是我的朋友吗吗", "你他是我的朋友吗"] },
    ],
  },

  L04a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你有孩子吗？", py: "nǐ yǒu háizi ma?", ru: "У тебя есть дети?" },
        { speaker: "Б", zh: "有，我有孩子。", py: "yǒu, wǒ yǒu háizi.", ru: "Да, у меня есть дети." },
        { speaker: "А", zh: "你的家人呢？", py: "nǐ de jiārén ne?", ru: "А твои родственники?" },
        { speaker: "Б", zh: "我妈妈也好。", py: "wǒ māma yě hǎo.", ru: "Моя мама тоже хорошо." },
      ],
      work: [
        { speaker: "А", zh: "你有家吗？", py: "nǐ yǒu jiā ma?", ru: "У тебя есть семья?" },
        { speaker: "Б", zh: "有，我有家人。", py: "yǒu, wǒ yǒu jiārén.", ru: "Да, у меня есть семья." },
        { speaker: "А", zh: "你姐姐呢？", py: "nǐ jiějie ne?", ru: "А твоя сестра?" },
        { speaker: "Б", zh: "她是我的姐姐。", py: "tā shì wǒ de jiějie.", ru: "Она моя сестра." },
      ],
      study: [
        { speaker: "А", zh: "你有弟弟吗？", py: "nǐ yǒu dìdi ma?", ru: "У тебя есть младший брат?" },
        { speaker: "Б", zh: "没有。我有妹妹。", py: "méiyǒu. wǒ yǒu mèimei.", ru: "Нет. У меня есть сестра." },
        { speaker: "А", zh: "你的哥哥呢？", py: "nǐ de gēge ne?", ru: "А твой старший брат?" },
        { speaker: "Б", zh: "他是学生。", py: "tā shì xuésheng.", ru: "Он студент." },
      ],
      self: [
        { speaker: "А", zh: "喂，你好！你有孩子吗？", py: "wéi, nǐ hǎo! nǐ yǒu háizi ma?", ru: "Алло, привет! У тебя есть дети?" },
        { speaker: "Б", zh: "有，我有女儿。", py: "yǒu, wǒ yǒu nǚ'ér.", ru: "Да, у меня есть дочь." },
        { speaker: "А", zh: "她的名字呢？", py: "tā de míngzi ne?", ru: "Как её зовут?" },
        { speaker: "Б", zh: "我的女儿是学生。", py: "wǒ de nǚ'ér shì xuésheng.", ru: "Моя дочь — студентка." },
      ],
    },
    listening: [
      { audio_zh: "有", py: "yǒu", options_ru: ["Иметь", "Не иметь", "Частица 呢", "Семья"], correct_index: 0 },
      { audio_zh: "没有", py: "méiyǒu", options_ru: ["Иметь", "Не иметь", "Нет (не/нет)", "Дом"], correct_index: 1 },
      { audio_zh: "爸爸", py: "bàba", options_ru: ["Мама", "Папа", "Брат", "Сестра"], correct_index: 1 },
    ],
    builder: [
      { prompt_ru: "«У тебя есть ребёнок?»", tokens: ["你", "有", "孩子", "吗"], answer: ["你", "有", "孩子", "吗"], g: "g04a1" },
      { prompt_ru: "«У меня нет брата, есть сестра»", tokens: ["我", "没有", "哥哥", "有", "妹妹"], answer: ["我", "没有", "哥哥", "有", "妹妹"], g: "g04a1" },
      { prompt_ru: "«А твоя мама?»", tokens: ["你", "的", "妈妈", "呢"], answer: ["你", "的", "妈妈", "呢"], g: "g04a2" },
    ],
    homework: [
      { ru: "У тебя есть сын?", expected_zh: "你有儿子吗", expected_py: "nǐ yǒu érzi ma" },
      { ru: "У меня есть сестра.", expected_zh: "我有妹妹", expected_py: "wǒ yǒu mèimei" },
      { ru: "А твой папа?", expected_zh: "你爸爸呢", expected_py: "nǐ bàba ne" },
    ],
    grammarEx: [
      { id: "g04a1", correct: "我没有哥哥", wrong: ["没有我哥哥", "我哥哥没有", "我没有有哥哥"] },
      { id: "g04a2", correct: "你妈妈呢", wrong: ["呢你妈妈", "你妈妈吗", "呢你妈妈的"] },
    ],
  },

  L04b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你有几个孩子？", py: "nǐ yǒu jǐ gè háizi?", ru: "Сколько у тебя детей?" },
        { speaker: "Б", zh: "我有两个孩子。", py: "wǒ yǒu liǎng gè háizi.", ru: "У меня двое детей." },
        { speaker: "А", zh: "你几岁？", py: "nǐ jǐ suì?", ru: "Сколько тебе лет?" },
        { speaker: "Б", zh: "我二十岁。", py: "wǒ èrshí suì.", ru: "Мне двадцать." },
      ],
      work: [
        { speaker: "А", zh: "你有几个朋友？", py: "nǐ yǒu jǐ gè péngyou?", ru: "Сколько у тебя друзей?" },
        { speaker: "Б", zh: "我有三个朋友。", py: "wǒ yǒu sān gè péngyou.", ru: "У меня три друга." },
        { speaker: "А", zh: "你几岁？", py: "nǐ jǐ suì?", ru: "Сколько тебе лет?" },
        { speaker: "Б", zh: "我二十五岁。", py: "wǒ èrshíwǔ suì.", ru: "Мне двадцать пять." },
      ],
      study: [
        { speaker: "А", zh: "你有几个同学？", py: "nǐ yǒu jǐ gè tóngxué?", ru: "Сколько у тебя одноклассников?" },
        { speaker: "Б", zh: "我有五个同学。", py: "wǒ yǒu wǔ gè tóngxué.", ru: "У меня пять одноклассников." },
        { speaker: "А", zh: "你几岁？", py: "nǐ jǐ suì?", ru: "Сколько тебе лет?" },
        { speaker: "Б", zh: "我十八岁。", py: "wǒ shíbā suì.", ru: "Мне восемнадцать." },
      ],
      self: [
        { speaker: "А", zh: "你有几个姐姐？", py: "nǐ yǒu jǐ gè jiějie?", ru: "Сколько у тебя старших сестёр?" },
        { speaker: "Б", zh: "一个。我有一个姐姐。", py: "yí gè. wǒ yǒu yí gè jiějie.", ru: "Одна. У меня одна сестра." },
        { speaker: "А", zh: "你妹妹几岁？", py: "nǐ mèimei jǐ suì?", ru: "Сколько лет твоей сестре?" },
        { speaker: "Б", zh: "她七岁。", py: "tā qī suì.", ru: "Ей семь." },
      ],
    },
    listening: [
      { audio_zh: "两", py: "liǎng", options_ru: ["Два (перед счётным)", "Два (èr)", "Один", "Три"], correct_index: 0 },
      { audio_zh: "岁", py: "suì", options_ru: ["Год возраста", "Ноль", "Счётное для семьи", "Сколько"], correct_index: 0 },
      { audio_zh: "几", py: "jǐ", options_ru: ["Сколько (до 10)", "Два", "Один", "Десять"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«У меня двое детей»", tokens: ["我", "有", "两", "个", "孩子"], answer: ["我", "有", "两", "个", "孩子"], g: "g04b2" },
      { prompt_ru: "«Сколько у тебя детей?»", tokens: ["你", "有", "几", "个", "孩子", "吗"], answer: ["你", "有", "几", "个", "孩子", "吗"], g: "g04b2" },
      { prompt_ru: "«Мне двадцать лет»", tokens: ["我", "二", "十", "岁"], answer: ["我", "二", "十", "岁"], g: "g04b1" },
    ],
    homework: [
      { ru: "У меня два брата.", expected_zh: "我有两个哥哥", expected_py: "wǒ yǒu liǎng gè gēge" },
      { ru: "Сколько тебе лет?", expected_zh: "你几岁", expected_py: "nǐ jǐ suì" },
      { ru: "У меня три одноклассника.", expected_zh: "我有三个同学", expected_py: "wǒ yǒu sān gè tóngxué" },
    ],
    grammarEx: [
      { id: "g04b1", correct: "二十五", wrong: ["五十二", "十二五", "二五"] },
      { id: "g04b2", correct: "两个孩子", wrong: ["两孩子个", "孩子两个", "个孩子两"] },
    ],
  },

  L05a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "今天星期几？", py: "jīntiān xīngqī jǐ?", ru: "Какой сегодня день недели?" },
        { speaker: "Б", zh: "今天星期一。", py: "jīntiān xīngqīyī.", ru: "Сегодня понедельник." },
        { speaker: "А", zh: "明天星期几？", py: "míngtiān xīngqī jǐ?", ru: "А завтра какой день?" },
        { speaker: "Б", zh: "明天星期日。", py: "míngtiān xīngqīrì.", ru: "Завтра воскресенье." },
      ],
      work: [
        { speaker: "А", zh: "今天是几月几号？", py: "jīntiān shì jǐ yuè jǐ hào?", ru: "Какое сегодня число?" },
        { speaker: "Б", zh: "今天是三月五号。", py: "jīntiān shì sān yuè wǔ hào.", ru: "Сегодня 5 марта." },
        { speaker: "А", zh: "明天是星期几？", py: "míngtiān shì xīngqī jǐ?", ru: "Завтра какой день недели?" },
        { speaker: "Б", zh: "明天是星期一。", py: "míngtiān shì xīngqīyī.", ru: "Завтра понедельник." },
      ],
      study: [
        { speaker: "А", zh: "昨天是星期几？", py: "zuótiān shì xīngqī jǐ?", ru: "Вчера какой день был?" },
        { speaker: "Б", zh: "昨天是星期六。", py: "zuótiān shì xīngqīliù.", ru: "Вчера была суббота." },
        { speaker: "А", zh: "今天几号？", py: "jīntiān jǐ hào?", ru: "Какое сегодня число?" },
        { speaker: "Б", zh: "今天是十月一号。", py: "jīntiān shì shí yuè yī hào.", ru: "Сегодня 1 октября." },
      ],
      self: [
        { speaker: "А", zh: "今年你几岁？", py: "jīnnián nǐ jǐ suì?", ru: "Сколько тебе лет в этом году?" },
        { speaker: "Б", zh: "我三十岁。", py: "wǒ sānshí suì.", ru: "Мне тридцать." },
        { speaker: "А", zh: "明年呢？", py: "míngnián ne?", ru: "А в следующем году?" },
        { speaker: "Б", zh: "明年我三十一岁。", py: "míngnián wǒ sānshíyī suì.", ru: "В следующем году мне будет тридцать один." },
      ],
    },
    listening: [
      { audio_zh: "今天", py: "jīntiān", options_ru: ["Сегодня", "Завтра", "Вчера", "День"], correct_index: 0 },
      { audio_zh: "明天", py: "míngtiān", options_ru: ["Сегодня", "Завтра", "Вчера", "Год"], correct_index: 1 },
      { audio_zh: "星期", py: "xīngqī", options_ru: ["Неделя", "Месяц", "Число", "День"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Сегодня 5 марта»", tokens: ["今天", "是", "三", "月", "五", "号"], answer: ["今天", "是", "三", "月", "五", "号"], g: "g05a1" },
      { prompt_ru: "«Завтра воскресенье»", tokens: ["明天", "是", "星期", "天"], answer: ["明天", "是", "星期", "天"], g: "g05a1" },
      { prompt_ru: "«В этом году мне тридцать лет»", tokens: ["今年", "我", "三", "十", "岁"], answer: ["今年", "我", "三", "十", "岁"], g: "g05a2" },
    ],
    homework: [
      { ru: "Сегодня пятница.", expected_zh: "今天是星期五", expected_py: "jīntiān shì xīngqīwǔ" },
      { ru: "Какой сегодня день недели?", expected_zh: "今天星期几", expected_py: "jīntiān xīngqī jǐ" },
      { ru: "Завтра 10-е число.", expected_zh: "明天是十号", expected_py: "míngtiān shì shí hào" },
    ],
    grammarEx: [
      { id: "g05a1", correct: "今天是三月五号", wrong: ["五号三月是今天", "今天五号三月是", "三月号五是今天"] },
      { id: "g05a2", correct: "今天星期一", wrong: ["星期今天一", "一星期今天", "今天一星期"] },
    ],
  },

  L05b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你会说汉语吗？", py: "nǐ huì shuō Hànyǔ ma?", ru: "Ты говоришь по-китайски?" },
        { speaker: "Б", zh: "我会说汉语。", py: "wǒ huì shuō Hànyǔ.", ru: "Я говорю по-китайски." },
        { speaker: "А", zh: "你会写汉字吗？", py: "nǐ huì xiě Hànzì ma?", ru: "Ты умеешь писать иероглифы?" },
        { speaker: "Б", zh: "不会。我不会写汉字。", py: "bù huì. wǒ bù huì xiě Hànzì.", ru: "Нет. Я не умею писать иероглифы." },
      ],
      work: [
        { speaker: "А", zh: "你会说中文吗？", py: "nǐ huì shuō Zhōngwén ma?", ru: "Ты говоришь по-китайски?" },
        { speaker: "Б", zh: "会，我会说中文。", py: "huì, wǒ huì shuō Zhōngwén.", ru: "Да, я говорю." },
        { speaker: "А", zh: "你会写吗？", py: "nǐ huì xiě ma?", ru: "Ты умеешь писать?" },
        { speaker: "Б", zh: "我会写汉字！", py: "wǒ huì xiě Hànzì!", ru: "Я умею писать иероглифы!" },
      ],
      study: [
        { speaker: "А", zh: "你会说汉语吗？", py: "nǐ huì shuō Hànyǔ ma?", ru: "Ты говоришь по-китайски?" },
        { speaker: "Б", zh: "我会说，我不会写。", py: "wǒ huì shuō, wǒ bù huì xiě.", ru: "Я говорю, но не умею писать." },
        { speaker: "А", zh: "你会写汉字吗？", py: "nǐ huì xiě Hànzì ma?", ru: "А иероглифы?" },
        { speaker: "Б", zh: "我会写一个字。", py: "wǒ huì xiě yí gè zì.", ru: "Я умею написать один иероглиф." },
      ],
      self: [
        { speaker: "А", zh: "你休息吧！", py: "nǐ xiūxi ba!", ru: "Отдыхай!" },
        { speaker: "Б", zh: "我会说汉语。", py: "wǒ huì shuō Hànyǔ.", ru: "Я говорю по-китайски." },
        { speaker: "А", zh: "你会写吗？", py: "nǐ huì xiě ma?", ru: "Ты умеешь писать?" },
        { speaker: "Б", zh: "我不会写汉字。", py: "wǒ bù huì xiě Hànzì.", ru: "Я не умею писать иероглифы." },
      ],
    },
    listening: [
      { audio_zh: "会", py: "huì", options_ru: ["Уметь/мочь", "Отдыхать", "Говорить", "Писать"], correct_index: 0 },
      { audio_zh: "汉语", py: "Hànyǔ", options_ru: ["Китайский язык", "Иероглиф", "Знак", "Сказать"], correct_index: 0 },
      { audio_zh: "汉字", py: "Hànzì", options_ru: ["Иероглиф", "Китайский язык", "Отдыхать", "Слова"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Ты говоришь по-китайски?»", tokens: ["你", "会", "说", "汉语", "吗"], answer: ["你", "会", "说", "汉语", "吗"], g: "g05b1" },
      { prompt_ru: "«Я умею писать иероглифы»", tokens: ["我", "会", "写", "汉字"], answer: ["我", "会", "写", "汉字"], g: "g05b1" },
      { prompt_ru: "«Я не умею говорить»", tokens: ["我", "不", "会", "说"], answer: ["我", "不", "会", "说"], g: "g05b1" },
    ],
    homework: [
      { ru: "Ты говоришь по-китайски?", expected_zh: "你会说汉语吗", expected_py: "nǐ huì shuō Hànyǔ ma" },
      { ru: "Я умею писать иероглифы.", expected_zh: "我会写汉字", expected_py: "wǒ huì xiě Hànzì" },
      { ru: "Я не умею говорить.", expected_zh: "我不会说", expected_py: "wǒ bù huì shuō" },
    ],
    grammarEx: [
      { id: "g05b1", correct: "我会说汉语", wrong: ["会我说汉语", "我说汉语会", "汉语我会说"] },
    ],
  },

  L06a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你想找什么？", py: "nǐ xiǎng zhǎo shénme?", ru: "Ты что ищешь?" },
        { speaker: "Б", zh: "我想找我的手机。", py: "wǒ xiǎng zhǎo wǒ de shǒujī.", ru: "Я ищу свой телефон." },
        { speaker: "А", zh: "你的手机号是多少？", py: "nǐ de shǒujī hào shì duōshao?", ru: "Какой у тебя номер телефона?" },
        { speaker: "Б", zh: "我想打电话。", py: "wǒ xiǎng dǎ diànhuà.", ru: "Мне нужно позвонить." },
      ],
      work: [
        { speaker: "А", zh: "你找我吗？", py: "nǐ zhǎo wǒ ma?", ru: "Ты меня ищешь?" },
        { speaker: "Б", zh: "是，我想问你。", py: "shì, wǒ xiǎng wèn nǐ.", ru: "Да, я хотел тебя спросить." },
        { speaker: "А", zh: "你问吧！", py: "nǐ wèn ba!", ru: "Спрашивай!" },
        { speaker: "Б", zh: "你的电脑呢？", py: "nǐ de diànnǎo ne?", ru: "А где твой компьютер?" },
      ],
      study: [
        { speaker: "А", zh: "你想问什么？", py: "nǐ xiǎng wèn shénme?", ru: "Ты что хочешь спросить?" },
        { speaker: "Б", zh: "你的字怎么写？", py: "nǐ de zì zěnme xiě?", ru: "Как пишется твой иероглиф?" },
        { speaker: "А", zh: "我问老师吧。", py: "wǒ wèn lǎoshī ba.", ru: "Спрошу у учителя." },
        { speaker: "Б", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
      ],
      self: [
        { speaker: "А", zh: "你想找谁？", py: "nǐ xiǎng zhǎo shéi?", ru: "Кого ты ищешь?" },
        { speaker: "Б", zh: "我想找我的儿子。", py: "wǒ xiǎng zhǎo wǒ de érzi.", ru: "Я ищу своего сына." },
        { speaker: "А", zh: "你打电话吧。", py: "nǐ dǎ diànhuà ba.", ru: "Позвони ему." },
        { speaker: "Б", zh: "好，我想打电话。", py: "hǎo, wǒ xiǎng dǎ diànhuà.", ru: "Хорошо, мне нужно позвонить." },
      ],
    },
    listening: [
      { audio_zh: "手机", py: "shǒujī", options_ru: ["Мобильный телефон", "Телефон", "Компьютер", "Спрашивать"], correct_index: 0 },
      { audio_zh: "打电话", py: "dǎ diànhuà", options_ru: ["Звонить", "Искать", "Телефон", "Компьютер"], correct_index: 0 },
      { audio_zh: "怎么", py: "zěnme", options_ru: ["Как", "Сколько", "Хотеть", "Вопрос"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Какой у тебя номер телефона?»", tokens: ["你", "的", "电话", "号", "是", "多少"], answer: ["你", "的", "电话", "号", "是", "多少"], g: "g06a2" },
      { prompt_ru: "«Я ищу свой телефон»", tokens: ["我", "想", "找", "我", "的", "手机"], answer: ["我", "想", "找", "我", "的", "手机"], g: "g06a1" },
      { prompt_ru: "«Ты меня ищешь?»", tokens: ["你", "找", "我", "吗"], answer: ["你", "找", "我", "吗"], g: "g06a1" },
    ],
    homework: [
      { ru: "Какой у тебя номер телефона?", expected_zh: "你的电话号是多少", expected_py: "nǐ de diànhuà hào shì duōshao" },
      { ru: "Мне нужно позвонить.", expected_zh: "我想打电话", expected_py: "wǒ xiǎng dǎ diànhuà" },
      { ru: "Как это пишется?", expected_zh: "怎么写", expected_py: "zěnme xiě" },
    ],
    grammarEx: [
      { id: "g06a1", correct: "我想打电话", wrong: ["打电话我想", "我想打电话吗", "我打电话想"] },
      { id: "g06a2", correct: "怎么写", wrong: ["写的怎么", "写怎么", "怎么写的"] },
    ],
  },

  L06b: {
    dialogue: {
      work: [
        { speaker: "А", zh: "你忙吗？", py: "nǐ máng ma?", ru: "Ты занят?" },
        { speaker: "Б", zh: "不忙，你问吧。", py: "bù máng, nǐ wèn ba.", ru: "Свободен, спрашивай." },
        { speaker: "А", zh: "我打电话问问题。", py: "wǒ dǎ diànhuà wèn wèntí.", ru: "Я позвонил по вопросу." },
        { speaker: "Б", zh: "我知道。", py: "wǒ zhīdào.", ru: "Я знаю." },
      ],
      travel: [
        { speaker: "А", zh: "你忙吗？", py: "nǐ máng ma?", ru: "Ты занят?" },
        { speaker: "Б", zh: "我不忙，你玩吧。", py: "wǒ bù máng, nǐ wán ba.", ru: "Я свободен, занимайся." },
        { speaker: "А", zh: "我知道一个事。", py: "wǒ zhīdào yí gè shì.", ru: "Я знаю одно дело." },
        { speaker: "Б", zh: "什么事？", py: "shénme shì?", ru: "Какое дело?" },
      ],
      study: [
        { speaker: "А", zh: "你会唱歌吗？", py: "nǐ huì chàng gē ma?", ru: "Ты умеешь петь?" },
        { speaker: "Б", zh: "我会唱歌。", py: "wǒ huì chàng gē.", ru: "Я умею петь." },
        { speaker: "А", zh: "你唱一个吧。", py: "nǐ chàng yí gè ba.", ru: "Спой одну (песню)." },
        { speaker: "Б", zh: "好，我唱歌。", py: "hǎo, wǒ chàng gē.", ru: "Хорошо, я пою." },
      ],
      self: [
        { speaker: "А", zh: "你忙吗？", py: "nǐ máng ma?", ru: "Ты занят?" },
        { speaker: "Б", zh: "不忙，我想玩。", py: "bù máng, wǒ xiǎng wán.", ru: "Нет, я хочу погулять." },
        { speaker: "А", zh: "我知道一个好事。", py: "wǒ zhīdào yí gè hǎo shì.", ru: "Я знаю одно хорошее дело." },
        { speaker: "Б", zh: "什么事？说吧！", py: "shénme shì? shuō ba!", ru: "Какое дело? Рассказывай!" },
      ],
    },
    listening: [
      { audio_zh: "知道", py: "zhīdào", options_ru: ["Знать", "Занятой", "Вопрос", "Дело"], correct_index: 0 },
      { audio_zh: "问题", py: "wèntí", options_ru: ["Вопрос/проблема", "Знать", "Занятой", "Дело"], correct_index: 0 },
      { audio_zh: "忙", py: "máng", options_ru: ["Занятой", "Знать", "Вопрос", "Песня"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Я позвонил по вопросу»", tokens: ["我", "打电话", "问", "问题"], answer: ["我", "打电话", "问", "问题"], g: "g06b1" },
      { prompt_ru: "«Я знаю одно дело»", tokens: ["我", "知道", "一", "个", "事"], answer: ["我", "知道", "一", "个", "事"], g: "g06b1" },
      { prompt_ru: "«Я умею петь»", tokens: ["我", "会", "唱", "歌"], answer: ["我", "会", "唱", "歌"], g: "g06b1" },
    ],
    homework: [
      { ru: "Ты занят?", expected_zh: "你忙吗", expected_py: "nǐ máng ma" },
      { ru: "Я позвонил по вопросу.", expected_zh: "我打电话问问题", expected_py: "wǒ dǎ diànhuà wèn wèntí" },
      { ru: "Я знаю одно дело.", expected_zh: "我知道一个事", expected_py: "wǒ zhīdào yí gè shì" },
    ],
    grammarEx: [
      { id: "g06b1", correct: "我打电话问问题", wrong: ["我问题问打电话", "打电话我问题问", "我问问题打电话"] },
    ],
  },

  L07a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "现在几点？", py: "xiànzài jǐ diǎn?", ru: "Сколько сейчас времени?" },
        { speaker: "Б", zh: "现在九点二十。", py: "xiànzài jiǔ diǎn èrshí.", ru: "Сейчас 9:20." },
        { speaker: "А", zh: "明天早上几点？", py: "míngtiān zǎoshang jǐ diǎn?", ru: "Завтра в какое время утром?" },
        { speaker: "Б", zh: "明天早上六点半。", py: "míngtiān zǎoshang liù diǎn bàn.", ru: "Завтра в 6:30 утра." },
      ],
      work: [
        { speaker: "А", zh: "现在几点？", py: "xiànzài jǐ diǎn?", ru: "Сколько сейчас времени?" },
        { speaker: "Б", zh: "现在下午三点。", py: "xiànzài xiàwǔ sān diǎn.", ru: "Сейчас 15:00." },
        { speaker: "А", zh: "你中午休息吧。", py: "nǐ zhōngwǔ xiūxi ba.", ru: "Отдыхай в обед." },
        { speaker: "Б", zh: "好，谢谢！我晚上不忙。", py: "hǎo, xièxie! wǒ wǎnshang bù máng.", ru: "Хорошо, спасибо! Вечером у меня свободно." },
      ],
      study: [
        { speaker: "А", zh: "今天中午几点？", py: "jīntiān zhōngwǔ jǐ diǎn?", ru: "Сколько сейчас времени в обед?" },
        { speaker: "Б", zh: "中午十二点。", py: "zhōngwǔ shí'èr diǎn.", ru: "Двенадцать." },
        { speaker: "А", zh: "你下午休息吗？", py: "nǐ xiàwǔ xiūxi ma?", ru: "Ты отдыхаешь после обеда?" },
        { speaker: "Б", zh: "我下午三点休息。", py: "wǒ xiàwǔ sān diǎn xiūxi.", ru: "Я отдыхаю в три после обеда." },
      ],
      self: [
        { speaker: "А", zh: "现在几点？", py: "xiànzài jǐ diǎn?", ru: "Сколько сейчас времени?" },
        { speaker: "Б", zh: "现在晚上十点。", py: "xiànzài wǎnshang shí diǎn.", ru: "Сейчас 22:00." },
        { speaker: "А", zh: "你白天忙吗？", py: "nǐ báitiān máng ma?", ru: "Ты занят днём?" },
        { speaker: "Б", zh: "我白天不忙，我晚上忙。", py: "wǒ báitiān bù máng, wǒ wǎnshang máng.", ru: "Днём нет, вечером занят." },
      ],
    },
    listening: [
      { audio_zh: "现在", py: "xiànzài", options_ru: ["Сейчас", "Время", "День", "Утро"], correct_index: 0 },
      { audio_zh: "分钟", py: "fēnzhōng", options_ru: ["Минута (длит.)", "Час", "Момент", "Минута"], correct_index: 0 },
      { audio_zh: "早上", py: "zǎoshang", options_ru: ["Утро", "После полудня", "Полдень", "Вечер"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Сейчас 8:30»", tokens: ["现在", "是", "八", "点", "半"], answer: ["现在", "是", "八", "点", "半"], g: "g07a1" },
      { prompt_ru: "«Завтра утром в какое время?»", tokens: ["你", "明天", "早上", "几", "点", "吗"], answer: ["你", "明天", "早上", "几", "点", "吗"], g: "g07a1" },
      { prompt_ru: "«Вечером я не занят»", tokens: ["我", "晚上", "不", "忙"], answer: ["我", "晚上", "不", "忙"], g: "g07a2" },
    ],
    homework: [
      { ru: "Сколько сейчас времени?", expected_zh: "现在几点", expected_py: "xiànzài jǐ diǎn" },
      { ru: "Сейчас 9:30.", expected_zh: "九点半", expected_py: "jiǔ diǎn bàn" },
      { ru: "Завтра утром в какое время?", expected_zh: "明天早上几点", expected_py: "míngtiān zǎoshang jǐ diǎn" },
    ],
    grammarEx: [
      { id: "g07a1", correct: "现在是八点半", wrong: ["八点半现在是", "现在点半八是", "点半是八现在"] },
      { id: "g07a2", correct: "我晚上不忙", wrong: ["晚上我忙不", "不忙我晚上", "我忙晚上不"] },
    ],
  },

  L07b: {
    dialogue: {
      work: [
        { speaker: "А", zh: "你几点上班？", py: "nǐ jǐ diǎn shàngbān?", ru: "Во сколько ты начинаешь работу?" },
        { speaker: "Б", zh: "我早上八点上班。", py: "wǒ zǎoshang bā diǎn shàngbān.", ru: "Я выхожу в 8 утра." },
        { speaker: "А", zh: "你几点下班？", py: "nǐ jǐ diǎn xiàbān?", ru: "Во сколько заканчиваешь?" },
        { speaker: "Б", zh: "我晚上六点半下班。", py: "wǒ wǎnshang liù diǎn bàn xiàbān.", ru: "В 18:30." },
      ],
      travel: [
        { speaker: "А", zh: "你上班吗？", py: "nǐ shàngbān ma?", ru: "Ты сегодня на работе?" },
        { speaker: "Б", zh: "不，我休息。", py: "bù, wǒ xiūxi.", ru: "Нет, я отдыхаю." },
        { speaker: "А", zh: "你明天上班吧。", py: "nǐ míngtiān shàngbān ba.", ru: "Завтра, наверное, выходишь?" },
        { speaker: "Б", zh: "是，我明天早上九点上班。", py: "shì, wǒ míngtiān zǎoshang jiǔ diǎn shàngbān.", ru: "Да, завтра в 9 утра." },
      ],
      study: [
        { speaker: "А", zh: "你几点起床？", py: "nǐ jǐ diǎn qǐchuáng?", ru: "Во сколько ты встаёшь?" },
        { speaker: "Б", zh: "我七点起床。", py: "wǒ qī diǎn qǐchuáng.", ru: "В семь." },
        { speaker: "А", zh: "你晚上几点睡觉？", py: "nǐ wǎnshang jǐ diǎn shuìjiào?", ru: "Во сколько ложишься спать?" },
        { speaker: "Б", zh: "我十点睡觉。", py: "wǒ shí diǎn shuìjiào.", ru: "В десять." },
      ],
      self: [
        { speaker: "А", zh: "你现在睡觉呢？", py: "nǐ xiànzài shuìjiào ne?", ru: "Ты сейчас спишь?" },
        { speaker: "Б", zh: "不，我回家呢。", py: "bù, wǒ huí jiā ne.", ru: "Нет, я иду домой." },
        { speaker: "А", zh: "你明天上班吗？", py: "nǐ míngtiān shàngbān ma?", ru: "Завтра на работу?" },
        { speaker: "Б", zh: "是，我八点上班。", py: "shì, wǒ bā diǎn shàngbān.", ru: "Да, в восемь." },
      ],
    },
    listening: [
      { audio_zh: "上班", py: "shàngbān", options_ru: ["Идти на работу", "Заканчивать работу", "Спать", "Вставать"], correct_index: 0 },
      { audio_zh: "下班", py: "xiàbān", options_ru: ["Идти на работу", "Заканчивать работу", "Возвращаться", "Работа"], correct_index: 1 },
      { audio_zh: "睡觉", py: "shuìjiào", options_ru: ["Спать", "Вставать", "Работа", "Компания"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Завтра ты на работе?»", tokens: ["你", "明天", "上班", "吧"], answer: ["你", "明天", "上班", "吧"], g: "g07b1" },
      { prompt_ru: "«Я иду домой»", tokens: ["我", "回", "家", "呢"], answer: ["我", "回", "家", "呢"], g: "g07b2" },
      { prompt_ru: "«Отдыхай сейчас»", tokens: ["你", "现在", "休息", "吧"], answer: ["你", "现在", "休息", "吧"], g: "g07b1" },
    ],
    homework: [
      { ru: "Во сколько ты начинаешь работу?", expected_zh: "你几点上班", expected_py: "nǐ jǐ diǎn shàngbān" },
      { ru: "Я заканчиваю работу в 18:30.", expected_zh: "我晚上六点半下班", expected_py: "wǒ wǎnshang liù diǎn bàn xiàbān" },
      { ru: "Я сейчас иду домой.", expected_zh: "我现在回家呢", expected_py: "wǒ xiànzài huí jiā ne" },
    ],
    grammarEx: [
      { id: "g07b1", correct: "你明天上班吧", wrong: ["吧你明天上班", "明天吧你上班", "你上班明天吧"] },
      { id: "g07b2", correct: "我回家呢", wrong: ["我呢回家", "回家我呢", "呢我回家"] },
    ],
  },

  L08a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你住在哪里？", py: "nǐ zhù zài nǎlǐ?", ru: "Где ты живёшь?" },
        { speaker: "Б", zh: "我住在你的前边。", py: "wǒ zhù zài nǐ de qián bian.", ru: "Я живу перед тобой." },
        { speaker: "А", zh: "你的家在这边吗？", py: "nǐ de jiā zài zhè bian ma?", ru: "Твой дом на этой стороне?" },
        { speaker: "Б", zh: "不，在那边。", py: "bù, zài nà bian.", ru: "Нет, на той." },
      ],
      work: [
        { speaker: "А", zh: "你的公司在哪里？", py: "nǐ de gōngsī zài nǎlǐ?", ru: "Где ваша компания?" },
        { speaker: "Б", zh: "在我的家后边。", py: "zài wǒ de jiā hòu bian.", ru: "За моим домом." },
        { speaker: "А", zh: "你在公司吗？", py: "nǐ zài gōngsī ma?", ru: "Ты в офисе?" },
        { speaker: "Б", zh: "是，我在公司里。", py: "shì, wǒ zài gōngsī lǐ.", ru: "Да, я в офисе." },
      ],
      study: [
        { speaker: "А", zh: "你在哪里呢？", py: "nǐ zài nǎlǐ ne?", ru: "Где ты сейчас?" },
        { speaker: "Б", zh: "我在这里。", py: "wǒ zài zhèlǐ.", ru: "Я здесь." },
        { speaker: "А", zh: "那儿是哪里？", py: "nàr shì nǎlǐ?", ru: "А где это там?" },
        { speaker: "Б", zh: "那是我的家。", py: "nà shì wǒ de jiā.", ru: "Там мой дом." },
      ],
      self: [
        { speaker: "А", zh: "你的妈妈在哪里？", py: "nǐ de māma zài nǎlǐ?", ru: "Где твоя мама?" },
        { speaker: "Б", zh: "她在家里。", py: "tā zài jiā lǐ.", ru: "Она дома." },
        { speaker: "А", zh: "你的孩子呢？", py: "nǐ de háizi ne?", ru: "А дети?" },
        { speaker: "Б", zh: "他们在外边玩呢。", py: "tāmen zài wài bian wán ne.", ru: "Они играют на улице." },
      ],
    },
    listening: [
      { audio_zh: "在", py: "zài", options_ru: ["Находиться", "Вверх", "Вниз", "Внутри"], correct_index: 0 },
      { audio_zh: "这里", py: "zhèlǐ", options_ru: ["Здесь", "Там", "Сторона", "Впереди"], correct_index: 0 },
      { audio_zh: "那边", py: "nà biān", options_ru: ["На той стороне", "Здесь", "Впереди", "Сзади"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Я живу перед тобой»", tokens: ["我", "住", "在", "你", "前", "边"], answer: ["我", "住", "在", "你", "前", "边"], g: "g08a2" },
      { prompt_ru: "«Ты в офисе?»", tokens: ["你", "在", "公司", "吗"], answer: ["你", "在", "公司", "吗"], g: "g08a2" },
      { prompt_ru: "«Она дома»", tokens: ["她", "在", "家", "里"], answer: ["她", "在", "家", "里"], g: "g08a1" },
    ],
    homework: [
      { ru: "Где ты живёшь?", expected_zh: "你住在哪里", expected_py: "nǐ zhù zài nǎlǐ" },
      { ru: "Я здесь.", expected_zh: "我在这里", expected_py: "wǒ zài zhèlǐ" },
      { ru: "Они играют на улице.", expected_zh: "他们在外边玩", expected_py: "tāmen zài wài bian wán" },
    ],
    grammarEx: [
      { id: "g08a1", correct: "家里", wrong: ["里家", "家上里", "家外边里"] },
      { id: "g08a2", correct: "我在公司", wrong: ["公司我在", "我公司在", "公司在里我"] },
    ],
  },

  L08b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你能找医生吗？", py: "nǐ néng zhǎo yīshēng ma?", ru: "Ты можешь найти врача?" },
        { speaker: "Б", zh: "我能找医生。医院在前边。", py: "wǒ néng zhǎo yīshēng. yīyuàn zài qián bian.", ru: "Могу. Больница впереди." },
        { speaker: "А", zh: "谢谢！你能找饭店吗？", py: "xièxie! nǐ néng zhǎo fàndiàn ma?", ru: "Спасибо! А ресторан найти сможешь?" },
        { speaker: "Б", zh: "能，饭店在那边。", py: "néng, fàndiàn zài nà bian.", ru: "Да, ресторан на той стороне." },
      ],
      work: [
        { speaker: "А", zh: "你能打电话吗？", py: "nǐ néng dǎ diànhuà ma?", ru: "Ты можешь позвонить?" },
        { speaker: "Б", zh: "能，我的手机在家里。", py: "néng, wǒ de shǒujī zài jiā lǐ.", ru: "Могу, мой телефон дома." },
        { speaker: "А", zh: "你能找电脑吗？", py: "nǐ néng zhǎo diànnǎo ma?", ru: "А компьютер найдёшь?" },
        { speaker: "Б", zh: "我的电脑在桌子上。", py: "wǒ de diànnǎo zài zhuōzi shàng.", ru: "Мой компьютер на столе." },
      ],
      study: [
        { speaker: "А", zh: "你能找书店吗？", py: "nǐ néng zhǎo shūdiàn ma?", ru: "Ты найдёшь книжный?" },
        { speaker: "Б", zh: "能，书店在超市前边。", py: "néng, shūdiàn zài chāoshì qián bian.", ru: "Да, книжный перед супермаркетом." },
        { speaker: "А", zh: "你能找电影院吗？", py: "nǐ néng zhǎo diànyǐngyuàn ma?", ru: "А кинотеатр?" },
        { speaker: "Б", zh: "能，电影院在商店里。", py: "néng, diànyǐngyuàn zài shāngdiàn lǐ.", ru: "Да, кинотеатр в торговом центре." },
      ],
      self: [
        { speaker: "А", zh: "你能找椅子吗？", py: "nǐ néng zhǎo yǐzi ma?", ru: "Ты найдёшь стул?" },
        { speaker: "Б", zh: "能，椅子在桌子下边。", py: "néng, yǐzi zài zhuōzi xià bian.", ru: "Да, стул под столом." },
        { speaker: "А", zh: "你的房间呢？", py: "nǐ de fángjiān ne?", ru: "А твоя комната?" },
        { speaker: "Б", zh: "我的房间在那里。", py: "wǒ de fángjiān zài nàlǐ.", ru: "Моя комната там." },
      ],
    },
    listening: [
      { audio_zh: "能", py: "néng", options_ru: ["Мочь", "Больница", "Врач", "Магазин"], correct_index: 0 },
      { audio_zh: "医院", py: "yīyuàn", options_ru: ["Больница", "Врач", "Супермаркет", "Книжный"], correct_index: 0 },
      { audio_zh: "桌子", py: "zhuōzi", options_ru: ["Стол", "Стул", "Комната", "Лава"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Ты можешь найти врача?»", tokens: ["你", "能", "找", "医生", "吗"], answer: ["你", "能", "找", "医生", "吗"], g: "g08b1" },
      { prompt_ru: "«Я могу найти книжный»", tokens: ["我", "能", "找", "书店"], answer: ["我", "能", "找", "书店"], g: "g08b1" },
      { prompt_ru: "«Я не могу найти»", tokens: ["我", "不", "能", "找"], answer: ["我", "不", "能", "找"], g: "g08b1" },
    ],
    homework: [
      { ru: "Ты можешь найти больницу?", expected_zh: "你能找医院吗", expected_py: "nǐ néng zhǎo yīyuàn ma" },
      { ru: "Мой телефон дома.", expected_zh: "我的手机在家里", expected_py: "wǒ de shǒujī zài jiā lǐ" },
      { ru: "Я не могу найти книжный.", expected_zh: "我不能找书店", expected_py: "wǒ bù néng zhǎo shūdiàn" },
    ],
    grammarEx: [
      { id: "g08b1", correct: "你能找医生吗", wrong: ["找医生你能吗", "你能吗找医生", "医生找能你吗"] },
    ],
  },

  L09a: {
    dialogue: {
      study: [
        { speaker: "А", zh: "学校里有三个学生吗？", py: "xuéxiào lǐ yǒu sān gè xuésheng ma?", ru: "В школе три студента?" },
        { speaker: "Б", zh: "学校里有三个学生。", py: "xuéxiào lǐ yǒu sān gè xuésheng.", ru: "В школе три студента." },
        { speaker: "А", zh: "你是大学生吗？", py: "nǐ shì dàxuéshēng ma?", ru: "Ты студент вуза?" },
        { speaker: "Б", zh: "不，我是中学生。", py: "bù, wǒ shì zhōngxuéshēng.", ru: "Нет, я ученик средней школы." },
      ],
      work: [
        { speaker: "А", zh: "你是大学生吗？", py: "nǐ shì dàxuéshēng ma?", ru: "Ты студент университета?" },
        { speaker: "Б", zh: "我是大学生，不是小学生。", py: "wǒ shì dàxuéshēng, bù shì xiǎoxuéshēng.", ru: "Я студент вуза, не первоклассник." },
        { speaker: "А", zh: "你的学校有多少人？", py: "nǐ de xuéxiào yǒu duōshao rén?", ru: "Сколько человек в вашей школе?" },
        { speaker: "Б", zh: "有一千人。", py: "yǒu yì qiān rén.", ru: "Тысяча." },
      ],
      travel: [
        { speaker: "А", zh: "这里在学校吗？", py: "zhèlǐ zài xuéxiào ma?", ru: "Это что, школа?" },
        { speaker: "Б", zh: "是，学校在前边。", py: "shì, xuéxiào zài qián bian.", ru: "Да, школа впереди." },
        { speaker: "А", zh: "学校里有三个老师吗？", py: "xuéxiào lǐ yǒu sān gè lǎoshī ma?", ru: "В школе три учителя?" },
        { speaker: "Б", zh: "不，学校里有三个老师。", py: "bù, xuéxiào lǐ yǒu sān gè lǎoshī.", ru: "Нет, в школе три учителя." },
      ],
      self: [
        { speaker: "А", zh: "你的儿子是学生吗？", py: "nǐ de érzi shì xuéshēng ma?", ru: "Твой сын ученик?" },
        { speaker: "Б", zh: "是，他是小学生，我的女儿是中学生。", py: "shì, tā shì xiǎoxuéshēng, wǒ de nǚ'ér shì zhōngxuéshēng.", ru: "Да, сын — в начальной, дочь — в средней школе." },
        { speaker: "А", zh: "你的女儿几岁？", py: "nǐ de nǚ'ér jǐ suì?", ru: "Сколько лет дочери?" },
        { speaker: "Б", zh: "她十四岁，是中学生。", py: "tā shísì suì, shì zhōngxuéshēng.", ru: "Ей четырнадцать, она в средней школе." },
      ],
    },
    listening: [
      { audio_zh: "学校", py: "xuéxiào", options_ru: ["Школа", "Университет", "Ученик нач. школы", "Средняя школа"], correct_index: 0 },
      { audio_zh: "大学", py: "dàxué", options_ru: ["Университет", "Школа", "Начальная школа", "Средняя школа"], correct_index: 0 },
      { audio_zh: "第", py: "dì", options_ru: ["Префикс порядкового", "Школа", "Студент", "Ученик"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«В школе десять студентов»", tokens: ["学校", "里", "有", "十", "个", "学生"], answer: ["学校", "里", "有", "十", "个", "学生"], g: "g09a1" },
      { prompt_ru: "«Ты студент университета?»", tokens: ["你", "是", "大学生", "吗"], answer: ["你", "是", "大学生", "吗"], g: "g09a1" },
      { prompt_ru: "«Она — третий студент»", tokens: ["她", "是", "第", "三", "个", "学生"], answer: ["她", "是", "第", "三", "个", "学生"], g: "g09a2" },
    ],
    homework: [
      { ru: "Здесь есть школа.", expected_zh: "这里在学校", expected_py: "zhèlǐ zài xuéxiào" },
      { ru: "Он ученик средней школы.", expected_zh: "他是中学生", expected_py: "tā shì zhōngxuéshēng" },
      { ru: "В школе тридцать учителей.", expected_zh: "学校里有三十个老师", expected_py: "xuéxiào lǐ yǒu sānshí gè lǎoshī" },
    ],
    grammarEx: [
      { id: "g09a1", correct: "学校里有学生", wrong: ["里有学校学生", "学校学生里有", "里有里学校学生"] },
      { id: "g09a2", correct: "第三个学生", wrong: ["三第学生个", "第三学生个", "学生第三"] },
    ],
  },

  L09b: {
    dialogue: {
      study: [
        { speaker: "А", zh: "你明天上午在学校学习吗？", py: "nǐ míngtiān shàngwǔ zài xuéxiào xuéxí ma?", ru: "Ты завтра утром учишься в школе?" },
        { speaker: "Б", zh: "是，我明天上午在学校学习。", py: "shì, wǒ míngtiān shàngwǔ zài xuéxiào xuéxí.", ru: "Да, завтра утром в школе." },
        { speaker: "А", zh: "你几点上课？", py: "nǐ jǐ diǎn shàngkè?", ru: "Во сколько у тебя занятия?" },
        { speaker: "Б", zh: "我八点上课，十二点下课。", py: "wǒ bā diǎn shàngkè, shí'èr diǎn xiàkè.", ru: "Начало в 8, конец в 12." },
      ],
      work: [
        { speaker: "А", zh: "你听见我吗？", py: "nǐ tīngjiàn wǒ ma?", ru: "Ты меня слышишь?" },
        { speaker: "Б", zh: "听见，你说吧。", py: "tīngjiàn, nǐ shuō ba.", ru: "Слышу, говори." },
        { speaker: "А", zh: "你看见我的书吗？", py: "nǐ kànjiàn wǒ de shū ma?", ru: "Ты видел мою книгу?" },
        { speaker: "Б", zh: "看见，在桌子上。", py: "kànjiàn, zài zhuōzi shàng.", ru: "Видел, на столе." },
      ],
      travel: [
        { speaker: "А", zh: "你听见什么？", py: "nǐ tīngjiàn shénme?", ru: "Что ты слышишь?" },
        { speaker: "Б", zh: "我听见歌。", py: "wǒ tīngjiàn gē.", ru: "Я слышу песню." },
        { speaker: "А", zh: "你看见什么？", py: "nǐ kànjiàn shénme?", ru: "А что видишь?" },
        { speaker: "Б", zh: "我看见一个学生。", py: "wǒ kànjiàn yí gè xuésheng.", ru: "Я вижу студента." },
      ],
      self: [
        { speaker: "А", zh: "你晚上读书吗？", py: "nǐ wǎnshang dúshū ma?", ru: "Ты вечером читаешь?" },
        { speaker: "Б", zh: "我不读书，我学汉语。", py: "wǒ bù dúshū, wǒ xué Hànyǔ.", ru: "Нет, я учу китайский." },
        { speaker: "А", zh: "你想学什么？", py: "nǐ xiǎng xué shénme?", ru: "Что хочешь выучить?" },
        { speaker: "Б", zh: "我想学汉字。", py: "wǒ xiǎng xué Hànzì.", ru: "Хочу выучить иероглифы." },
      ],
    },
    listening: [
      { audio_zh: "学习", py: "xuéxí", options_ru: ["Учиться", "Урок", "Чит. вслух", "Слушать"], correct_index: 0 },
      { audio_zh: "上课", py: "shàngkè", options_ru: ["Начало урока", "Конец урока", "Книга", "Урок"], correct_index: 0 },
      { audio_zh: "书", py: "shū", options_ru: ["Книга", "Учиться", "Урок", "Читать"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Завтра утром я учусь в школе»", tokens: ["明天", "上午", "我", "在", "学校", "学习"], answer: ["明天", "上午", "我", "在", "学校", "学习"], g: "g09b1" },
      { prompt_ru: "«Я слышу тебя»", tokens: ["你", "听", "见", "我", "吗"], answer: ["你", "听", "见", "我", "吗"], g: "g09b1" },
      { prompt_ru: "«Я сейчас читаю»", tokens: ["我", "现在", "读书", "呢"], answer: ["我", "现在", "读书", "呢"], g: "g09b1" },
    ],
    homework: [
      { ru: "Завтра утром я учусь в школе.", expected_zh: "我明天上午在学校学习", expected_py: "wǒ míngtiān shàngwǔ zài xuéxiào xuéxí" },
      { ru: "Во сколько начинаются занятия?", expected_zh: "几点上课", expected_py: "jǐ diǎn shàngkè" },
      { ru: "Я тебя слышу.", expected_zh: "我听见你", expected_py: "wǒ tīngjiàn nǐ" },
    ],
    grammarEx: [
      { id: "g09b1", correct: "我明天在学校学习", wrong: ["明天学校我学习在", "我学习在学校明天", "学校明天我学习在"] },
    ],
  },

  L10a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "这苹果多少钱？", py: "zhè píngguǒ duōshao qián?", ru: "Сколько стоят эти яблоки?" },
        { speaker: "Б", zh: "一个十块。", py: "yí gè shí kuài.", ru: "По десять юаней." },
        { speaker: "А", zh: "真便宜！我买两个吧。", py: "zhēn piányi! wǒ mǎi liǎng gè ba.", ru: "Дёшево! Возьму два." },
        { speaker: "Б", zh: "好！", py: "hǎo!", ru: "Договорились!" },
      ],
      work: [
        { speaker: "А", zh: "这手机多少钱？", py: "zhè shǒujī duōshao qián?", ru: "Сколько стоит этот телефон?" },
        { speaker: "Б", zh: "三千块。", py: "sān qiān kuài.", ru: "Три тысячи." },
        { speaker: "А", zh: "真贵！", py: "zhēn guì!", ru: "Дорого!" },
        { speaker: "Б", zh: "不贵，真便宜。", py: "bù guì, zhēn piányi.", ru: "Не дорого, дёшево." },
      ],
      study: [
        { speaker: "А", zh: "书多少钱？", py: "shū duōshao qián?", ru: "Сколько стоят книги?" },
        { speaker: "Б", zh: "一个二十块。", py: "yí gè èrshí kuài.", ru: "По двадцать." },
        { speaker: "А", zh: "真便宜，我买一个。", py: "zhēn piányi, wǒ mǎi yí gè.", ru: "Дёшево, возьму одну." },
        { speaker: "Б", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
      ],
      self: [
        { speaker: "А", zh: "这苹果怎么样？", py: "zhè píngguǒ zěnmeyàng?", ru: "Как эти яблоки?" },
        { speaker: "Б", zh: "真好，便宜。", py: "zhēn hǎo, piányi.", ru: "Хорошие, дешёвые." },
        { speaker: "А", zh: "我买五个苹果吧。", py: "wǒ mǎi wǔ gè píngguǒ ba.", ru: "Возьму пять яблок." },
        { speaker: "Б", zh: "好！", py: "hǎo!", ru: "Хорошо!" },
      ],
    },
    listening: [
      { audio_zh: "便宜", py: "piányi", options_ru: ["Дешёвый", "Дорогой", "Деньги", "Покупать"], correct_index: 0 },
      { audio_zh: "贵", py: "guì", options_ru: ["Дорогой", "Дешёвый", "Вещь", "Юань"], correct_index: 0 },
      { audio_zh: "钱", py: "qián", options_ru: ["Деньги", "Юань (разг.)", "Продавать", "Дорогой"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Сколько стоит это яблоко?»", tokens: ["这", "苹果", "多少", "钱"], answer: ["这", "苹果", "多少", "钱"], g: "g10a1" },
      { prompt_ru: "«Одно — десять юаней»", tokens: ["一", "个", "十", "块"], answer: ["一", "个", "十", "块"], g: "g10a1" },
      { prompt_ru: "«Как эта вещь?»", tokens: ["这", "个", "东西", "怎么样"], answer: ["这", "个", "东西", "怎么样"], g: "g10a2" },
    ],
    homework: [
      { ru: "Сколько стоит этот телефон?", expected_zh: "这手机多少钱", expected_py: "zhè shǒujī duōshao qián" },
      { ru: "Очень дёшево!", expected_zh: "真便宜", expected_py: "zhēn piányi" },
      { ru: "Я куплю два.", expected_zh: "我买两个", expected_py: "wǒ mǎi liǎng gè" },
    ],
    grammarEx: [
      { id: "g10a1", correct: "十个十块", wrong: ["十块十", "块钱十个", "十个十块钱"] },
      { id: "g10a2", correct: "这个怎么样", wrong: ["怎么样这个", "这个很怎么样", "这个怎么样很"] },
    ],
  },

  L10b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "这件衣服多少钱？", py: "zhè jiàn yīfu duōshao qián?", ru: "Сколько стоит это платье?" },
        { speaker: "Б", zh: "一件五十块。", py: "yí jiàn wǔshí kuài.", ru: "Пятьдесят за штуку." },
        { speaker: "А", zh: "真漂亮！我买这个。", py: "zhēn piàoliang! wǒ mǎi zhège.", ru: "Красивое! Возьму это." },
        { speaker: "Б", zh: "好，你的衣服很好看。", py: "hǎo, nǐ de yīfu hěn hǎokàn.", ru: "Хорошо, на тебе красиво." },
      ],
      work: [
        { speaker: "А", zh: "那个是什么？", py: "nàge shì shénme?", ru: "А что это вон там?" },
        { speaker: "Б", zh: "那是我的新电脑。", py: "nà shì wǒ de xīn diànnǎo.", ru: "Это мой новый компьютер." },
        { speaker: "А", zh: "真大！", py: "zhēn dà!", ru: "Какой большой!" },
        { speaker: "Б", zh: "是，很大。", py: "shì, hěn dà.", ru: "Да, большой." },
      ],
      study: [
        { speaker: "А", zh: "你的书是新的吗？", py: "nǐ de shū shì xīn de ma?", ru: "Твоя книга новая?" },
        { speaker: "Б", zh: "是，新书。", py: "shì, xīn shū.", ru: "Да, новая." },
        { speaker: "А", zh: "这些书好看吗？", py: "zhèxiē shū hǎokàn ma?", ru: "Эти книги интересные?" },
        { speaker: "Б", zh: "有些好看，有些不好看。", py: "yǒuxiē hǎokàn, yǒuxiē bù hǎokàn.", ru: "Некоторые да, некоторые нет." },
      ],
      self: [
        { speaker: "А", zh: "你的新衣服漂亮吗？", py: "nǐ de xīn yīfu piàoliang ma?", ru: "Твоя новая одежда красивая?" },
        { speaker: "Б", zh: "很漂亮，我妈妈买。", py: "hěn piàoliang, wǒ māma mǎi.", ru: "Очень, купила мама." },
        { speaker: "А", zh: "哪个是你的？", py: "nǎge shì nǐ de?", ru: "Какой из них твой?" },
        { speaker: "Б", zh: "那个大的是我的。", py: "nàge dà de shì wǒ de.", ru: "Большой — мой." },
      ],
    },
    listening: [
      { audio_zh: "漂亮", py: "piàoliang", options_ru: ["Красивый", "Большой", "Новый", "Симпатичный"], correct_index: 0 },
      { audio_zh: "衣服", py: "yīfu", options_ru: ["Одежда", "Счётное для одежды", "Дорогой", "Вещь"], correct_index: 0 },
      { audio_zh: "大", py: "dà", options_ru: ["Большой", "Маленький", "Новый", "Красивый"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Моя одежда очень красивая»", tokens: ["我", "的", "衣服", "很", "漂亮"], answer: ["我", "的", "衣服", "很", "漂亮"], g: "g10b1" },
      { prompt_ru: "«Эта книга интересная?»", tokens: ["这", "本", "书", "好看", "吗"], answer: ["这", "本", "书", "好看", "吗"], g: "g10b1" },
      { prompt_ru: "«Тот — большой»", tokens: ["那", "个", "是", "大", "的"], answer: ["那", "个", "是", "大", "的"], g: "g10b1" },
    ],
    homework: [
      { ru: "Это платье красивое?", expected_zh: "这件衣服漂亮吗", expected_py: "zhè jiàn yīfu piàoliang ma" },
      { ru: "Мой новый компьютер большой.", expected_zh: "我的新电脑很大", expected_py: "wǒ de xīn diànnǎo hěn dà" },
      { ru: "Какой из них твой?", expected_zh: "哪个是你的", expected_py: "nǎge shì nǐ de" },
    ],
    grammarEx: [
      { id: "g10b1", correct: "我的衣服很漂亮", wrong: ["衣服我的漂亮很", "很我的衣服漂亮", "漂亮很我的衣服"] },
    ],
  },

  L11a: {
    dialogue: {
      study: [
        { speaker: "А", zh: "你正在学汉语吗？", py: "nǐ zhèngzài xué Hànyǔ ma?", ru: "Ты сейчас учишь китайский?" },
        { speaker: "Б", zh: "是，我正在学习。", py: "shì, wǒ zhèngzài xuéxí.", ru: "Да, сейчас учусь." },
        { speaker: "А", zh: "你觉得汉语怎么样？", py: "nǐ juéde Hànyǔ zěnmeyàng?", ru: "Как тебе китайский?" },
        { speaker: "Б", zh: "我觉得汉语很好，我喜欢汉语。", py: "wǒ juéde Hànyǔ hěn hǎo, wǒ xǐhuan Hànyǔ.", ru: "Китайский отличный, мне нравится." },
      ],
      work: [
        { speaker: "А", zh: "你正在工作吗？", py: "nǐ zhèngzài gōngzuò ma?", ru: "Ты сейчас работаешь?" },
        { speaker: "Б", zh: "是，我正在工作。", py: "shì, wǒ zhèngzài gōngzuò.", ru: "Да, работаю." },
        { speaker: "А", zh: "你觉得这个工作好吗？", py: "nǐ juéde zhège gōngzuò hǎo ma?", ru: "Тебе нравится эта работа?" },
        { speaker: "Б", zh: "我觉得很好，我喜欢这个工作。", py: "wǒ juéde hěn hǎo, wǒ xǐhuan zhège gōngzuò.", ru: "Всё отлично, работа нравится." },
      ],
      travel: [
        { speaker: "А", zh: "你正在读书吗？", py: "nǐ zhèngzài dúshū ma?", ru: "Ты сейчас читаешь?" },
        { speaker: "Б", zh: "不，我在学习。", py: "bù, wǒ zài xuéxí.", ru: "Нет, сейчас учусь." },
        { speaker: "А", zh: "你觉得汉语好吗？", py: "nǐ juéde Hànyǔ hǎo ma?", ru: "Китайский хороший, как тебе?" },
        { speaker: "Б", zh: "我觉得汉语很好，我喜欢汉语。", py: "wǒ juéde Hànyǔ hěn hǎo, wǒ xǐhuan Hànyǔ.", ru: "Китайский отличный, мне нравится." },
      ],
      self: [
        { speaker: "А", zh: "你爱你的女儿吗？", py: "nǐ ài nǐ de nǚ'ér ma?", ru: "Ты любишь свою дочь?" },
        { speaker: "Б", zh: "是，我爱我的女儿。", py: "shì, wǒ ài wǒ de nǚ'ér.", ru: "Да, я люблю дочь." },
        { speaker: "А", zh: "她喜欢什么？", py: "tā xǐhuan shénme?", ru: "Что она любит?" },
        { speaker: "Б", zh: "她喜欢读书。", py: "tā xǐhuan dúshū.", ru: "Она любит читать." },
      ],
    },
    listening: [
      { audio_zh: "正在", py: "zhèngzài", options_ru: ["Прямо сейчас (в процессе)", "Хотеть", "Нравиться", "Любить"], correct_index: 0 },
      { audio_zh: "觉得", py: "juéde", options_ru: ["Считать/чувствовать", "Правильный", "Носить", "В процессе"], correct_index: 0 },
      { audio_zh: "喜欢", py: "xǐhuan", options_ru: ["Нравиться", "Любить", "Правильный", "Носить"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Ты сейчас читаешь?»", tokens: ["你", "正在", "读书", "吗"], answer: ["你", "正在", "读书", "吗"], g: "g11a2" },
      { prompt_ru: "«(Ты) нравишься или нет?»", tokens: ["你", "喜欢", "不", "喜欢"], answer: ["你", "喜欢", "不", "喜欢"], g: "g11a1" },
      { prompt_ru: "«Я работаю прямо сейчас»", tokens: ["我", "正在", "工作", "呢"], answer: ["我", "正在", "工作", "呢"], g: "g11a2" },
    ],
    homework: [
      { ru: "Ты сейчас работаешь?", expected_zh: "你正在工作吗", expected_py: "nǐ zhèngzài gōngzuò ma" },
      { ru: "Мне кажется, хорошо.", expected_zh: "我觉得好", expected_py: "wǒ juéde hǎo" },
      { ru: "Тебе нравится китайский?", expected_zh: "你喜欢汉语吗", expected_py: "nǐ xǐhuan Hànyǔ ma" },
    ],
    grammarEx: [
      { id: "g11a1", correct: "你喜欢汉语吗", wrong: ["你吗汉语喜欢", "喜欢汉语你吗", "你汉语喜欢吗吗"] },
      { id: "g11a2", correct: "我正在工作", wrong: ["工作我正在", "正在我工作", "我工作正在"] },
    ],
  },

  L11b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你要什么？", py: "nǐ yào shénme?", ru: "Что тебе нужно?" },
        { speaker: "Б", zh: "我要一个新电脑。", py: "wǒ yào yí gè xīn diànnǎo.", ru: "Мне нужен новый компьютер." },
        { speaker: "А", zh: "非常便宜，你买吗？", py: "fēicháng piányi, nǐ mǎi ma?", ru: "Очень дёшево, купишь?" },
        { speaker: "Б", zh: "好，我要买。", py: "hǎo, wǒ yào mǎi.", ru: "Хорошо, куплю." },
      ],
      work: [
        { speaker: "А", zh: "你明天要工作吗？", py: "nǐ míngtiān yào gōngzuò ma?", ru: "Ты завтра работаешь?" },
        { speaker: "Б", zh: "是，我要工作。", py: "shì, wǒ yào gōngzuò.", ru: "Да, буду работать." },
        { speaker: "А", zh: "你的工作多吗？", py: "nǐ de gōngzuò duō ma?", ru: "Много работы?" },
        { speaker: "Б", zh: "非常多，我不想工作。", py: "fēicháng duō, wǒ bù xiǎng gōngzuò.", ru: "Очень много, не хочу работать." },
      ],
      study: [
        { speaker: "А", zh: "你要学什么？", py: "nǐ yào xué shénme?", ru: "Что ты хочешь учить?" },
        { speaker: "Б", zh: "我要学汉字。", py: "wǒ yào xué Hànzì.", ru: "Хочу выучить иероглифы." },
        { speaker: "А", zh: "你要读书吗？", py: "nǐ yào dúshū ma?", ru: "Будешь читать?" },
        { speaker: "Б", zh: "我有很多书，我要多读书。", py: "wǒ yǒu hěn duō shū, wǒ yào duō dúshū.", ru: "У меня много книг, буду много читать." },
      ],
      self: [
        { speaker: "А", zh: "你爱猫吗？", py: "nǐ ài māo ma?", ru: "Ты любишь кошек?" },
        { speaker: "Б", zh: "我爱猫，不爱狗。", py: "wǒ ài māo, bù ài gǒu.", ru: "Люблю кошек, собак нет." },
        { speaker: "А", zh: "你家有几只猫？", py: "nǐ jiā yǒu jǐ zhī māo?", ru: "Сколько у тебя кошек?" },
        { speaker: "Б", zh: "我有两只猫，一只狗。", py: "wǒ yǒu liǎng zhī māo, yì zhī gǒu.", ru: "Две кошки и одна собака." },
      ],
    },
    listening: [
      { audio_zh: "要", py: "yào", options_ru: ["Хотеть/нужно", "Много", "Кошка", "Чрезвычайно"], correct_index: 0 },
      { audio_zh: "非常", py: "fēicháng", options_ru: ["Чрезвычайно", "Очень (很)", "Мало", "Хотеть"], correct_index: 0 },
      { audio_zh: "猫", py: "māo", options_ru: ["Кошка", "Собака", "Счётное для животных", "Хотеть"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Мне нужен новый компьютер»", tokens: ["我", "要", "一", "个", "新", "电脑"], answer: ["我", "要", "一", "个", "新", "电脑"], g: "g11b1" },
      { prompt_ru: "«Тебе не нужно много»", tokens: ["你", "不", "要", "多"], answer: ["你", "不", "要", "多"], g: "g11b1" },
      { prompt_ru: "«Мне нужны две собаки»", tokens: ["我", "要", "两", "只", "狗"], answer: ["我", "要", "两", "只", "狗"], g: "g11b1" },
    ],
    homework: [
      { ru: "Мне нужны три книги.", expected_zh: "我要三本书", expected_py: "wǒ yào sān běn shū" },
      { ru: "Я люблю кошек, но не собак.", expected_zh: "我爱猫，不爱狗", expected_py: "wǒ ài māo, bù ài gǒu" },
      { ru: "Что тебе нужно?", expected_zh: "你要什么", expected_py: "nǐ yào shénme" },
    ],
    grammarEx: [
      { id: "g11b1", correct: "我要三本书", wrong: ["我书三本要", "要三本书我", "我三本要书"] },
    ],
  },

  L12a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "今天天气怎么样？", py: "jīntiān tiānqì zěnmeyàng?", ru: "Какая сегодня погода?" },
        { speaker: "Б", zh: "今天冷，下雪了。", py: "jīntiān lěng, xià xuě le.", ru: "Холодно, идёт снег." },
        { speaker: "А", zh: "你冷吗？", py: "nǐ lěng ma?", ru: "Тебе холодно?" },
        { speaker: "Б", zh: "不冷，我很好。", py: "bù lěng, wǒ hěn hǎo.", ru: "Нет, всё в порядке." },
      ],
      work: [
        { speaker: "А", zh: "明天天气怎么样？", py: "míngtiān tiānqì zěnmeyàng?", ru: "Какая завтра погода?" },
        { speaker: "Б", zh: "明天下雨。", py: "míngtiān xià yǔ.", ru: "Завтра дождь." },
        { speaker: "А", zh: "你明天工作吗？", py: "nǐ míngtiān gōngzuò ma?", ru: "Ты завтра работаешь?" },
        { speaker: "Б", zh: "是，我在家工作。", py: "shì, wǒ zài jiā gōngzuò.", ru: "Да, буду работать из дома." },
      ],
      study: [
        { speaker: "А", zh: "昨天下雪了，你上学吗？", py: "zuótiān xià xuě le, nǐ shàngxué ma?", ru: "Вчера шёл снег, ты в школу ходил?" },
        { speaker: "Б", zh: "我上学了。", py: "wǒ shàngxué le.", ru: "Я ходил в школу." },
        { speaker: "А", zh: "冷不冷？", py: "lěng bù lěng?", ru: "Холодно было?" },
        { speaker: "Б", zh: "很冷，我喜欢雪。", py: "hěn lěng, wǒ xǐhuan xuě.", ru: "Холодно, но я люблю снег." },
      ],
      self: [
        { speaker: "А", zh: "今天热吗？", py: "jīntiān rè ma?", ru: "Сегодня жарко?" },
        { speaker: "Б", zh: "是，非常热。", py: "shì, fēicháng rè.", ru: "Да, очень жарко." },
        { speaker: "А", zh: "你女儿冷吗？", py: "nǐ nǚ'ér lěng ma?", ru: "Дочери не холодно?" },
        { speaker: "Б", zh: "不冷，她很好。", py: "bù lěng, tā hěn hǎo.", ru: "Нет, у неё всё хорошо." },
      ],
    },
    listening: [
      { audio_zh: "天气", py: "tiānqì", options_ru: ["Погода", "Дождь", "Холодный", "Частица изменения"], correct_index: 0 },
      { audio_zh: "下雨", py: "xià yǔ", options_ru: ["Идти (дождю)", "Идти (снегу)", "Дождь (сущ.)", "Жаркий"], correct_index: 0 },
      { audio_zh: "冷", py: "lěng", options_ru: ["Холодный", "Жаркий", "Дождь", "Погода"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Сегодня утром шёл дождь»", tokens: ["今天", "早上", "下雨", "了"], answer: ["今天", "早上", "下雨", "了"], g: "g12a1" },
      { prompt_ru: "«Вчера шёл снег?»", tokens: ["昨天", "下", "雪", "了", "吗"], answer: ["昨天", "下", "雪", "了", "吗"], g: "g12a2" },
      { prompt_ru: "«Сейчас погода очень холодная»", tokens: ["现在", "天气", "很", "冷"], answer: ["现在", "天气", "很", "冷"], g: "g12a1" },
    ],
    homework: [
      { ru: "Сегодня идёт дождь.", expected_zh: "今天下雨了", expected_py: "jīntiān xià yǔ le" },
      { ru: "Холодно или нет?", expected_zh: "冷不冷", expected_py: "lěng bù lěng" },
      { ru: "Вчера шёл снег.", expected_zh: "昨天下雪了", expected_py: "zuótiān xià xuě le" },
    ],
    grammarEx: [
      { id: "g12a1", correct: "昨天下雨了", wrong: ["下雨了昨天", "了昨天雨下", "雨昨天下"] },
      { id: "g12a2", correct: "今天下雨了", wrong: ["今天下了雨了", "了今天下雨", "今天雨下"] },
    ],
  },

  L12b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "这水果好吃吗？", py: "zhè shuǐguǒ hǎochī ma?", ru: "Эти фрукты вкусные?" },
        { speaker: "Б", zh: "好吃，非常好吃。", py: "hǎochī, fēicháng hǎochī.", ru: "Вкусные, очень вкусные." },
        { speaker: "А", zh: "太贵了！", py: "tài guì le!", ru: "Слишком дорого!" },
        { speaker: "Б", zh: "不贵，真便宜。", py: "bù guì, zhēn piányi.", ru: "Не дорого, дёшево." },
      ],
      work: [
        { speaker: "А", zh: "你怎么了？", py: "nǐ zěnme le?", ru: "Что с тобой?" },
        { speaker: "Б", zh: "我生病了。", py: "wǒ shēngbìng le.", ru: "Я заболел." },
        { speaker: "А", zh: "你明天看病吗？", py: "nǐ míngtiān kànbìng ma?", ru: "Пойдёшь завтра к врачу?" },
        { speaker: "Б", zh: "是，我明天看病。", py: "shì, wǒ míngtiān kànbìng.", ru: "Да, пойду завтра." },
      ],
      study: [
        { speaker: "А", zh: "今天太冷了，你上学吗？", py: "jīntiān tài lěng le, nǐ shàngxué ma?", ru: "Сегодня слишком холодно, в школу идёшь?" },
        { speaker: "Б", zh: "我上学了。我有点儿冷。", py: "wǒ shàngxué le. wǒ yǒudiǎnr lěng.", ru: "Я в школе. Немного замерз." },
        { speaker: "А", zh: "你的学校冷吗？", py: "nǐ de xuéxiào lěng ma?", ru: "В школе холодно?" },
        { speaker: "Б", zh: "有点儿冷，学习很好。", py: "yǒudiǎnr lěng, xuéxí hěn hǎo.", ru: "Немного, но занятия отличные." },
      ],
      self: [
        { speaker: "А", zh: "你妈妈生病了吗？", py: "nǐ māma shēngbìng le ma?", ru: "Мама заболела?" },
        { speaker: "Б", zh: "是，她生病了。", py: "shì, tā shēngbìng le.", ru: "Да, она заболела." },
        { speaker: "А", zh: "你妈妈明天看病吗？", py: "nǐ māma míngtiān kànbìng ma?", ru: "Она завтра к врачу?" },
        { speaker: "Б", zh: "是，我们明天看病。", py: "shì, wǒmen míngtiān kànbìng.", ru: "Да, пойдём завтра вместе." },
      ],
    },
    listening: [
      { audio_zh: "太", py: "tài", options_ru: ["Слишком", "Немного", "Болеть", "Вкусный"], correct_index: 0 },
      { audio_zh: "生病", py: "shēngbìng", options_ru: ["Заболеть", "Идти к врачу", "Болезнь (сущ.)", "Слишком"], correct_index: 0 },
      { audio_zh: "好吃", py: "hǎochī", options_ru: ["Вкусный", "Пить", "Хлеб", "Немного"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Сегодня слишком холодно»", tokens: ["今天", "太", "冷", "了"], answer: ["今天", "太", "冷", "了"], g: "g12b1" },
      { prompt_ru: "«Вчера я заболел»", tokens: ["我", "昨天", "生病", "了"], answer: ["我", "昨天", "生病", "了"], g: "g12b1" },
      { prompt_ru: "«Тебе кажется, слишком холодно?»", tokens: ["你", "觉得", "太", "冷", "吗"], answer: ["你", "觉得", "太", "冷", "吗"], g: "g12b1" },
    ],
    homework: [
      { ru: "Очень жарко!", expected_zh: "太热了", expected_py: "tài rè le" },
      { ru: "Я заболел.", expected_zh: "我生病了", expected_py: "wǒ shēngbìng le" },
      { ru: "Мне немного холодно.", expected_zh: "我有点儿冷", expected_py: "wǒ yǒudiǎnr lěng" },
    ],
    grammarEx: [
      { id: "g12b1", correct: "今天太冷了", wrong: ["今天冷太了", "太今天冷了", "今天太冷"] },
    ],
  },

  L13a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "我想喝茶。", py: "wǒ xiǎng hē chá.", ru: "Хочу выпить чаю." },
        { speaker: "Б", zh: "好，你喝茶。", py: "hǎo, nǐ hē chá.", ru: "Хорошо, пей чай." },
        { speaker: "А", zh: "我可以喝水吗？", py: "wǒ kěyǐ hē shuǐ ma?", ru: "Можно мне воды?" },
        { speaker: "Б", zh: "可以，给你水。", py: "kěyǐ, gěi nǐ shuǐ.", ru: "Можно, вот вода." },
      ],
      work: [
        { speaker: "А", zh: "我可以喝牛奶吗？", py: "wǒ kěyǐ hē niúnǎi ma?", ru: "Можно мне молока?" },
        { speaker: "Б", zh: "可以。", py: "kěyǐ.", ru: "Можно." },
        { speaker: "А", zh: "你喝一下茶吧。", py: "nǐ hē yíxià chá ba.", ru: "Отпей немного чаю." },
        { speaker: "Б", zh: "好，我喝一下。", py: "hǎo, wǒ hē yíxià.", ru: "Ладно, отпью немного." },
      ],
      study: [
        { speaker: "А", zh: "老师，我可以喝水吗？", py: "lǎoshī, wǒ kěyǐ hē shuǐ ma?", ru: "Учитель, можно мне воды?" },
        { speaker: "Б", zh: "可以，你喝吧。", py: "kěyǐ, nǐ hē ba.", ru: "Можно, пей." },
        { speaker: "А", zh: "谢谢！我可以喝茶吗？", py: "xièxie! wǒ kěyǐ hē chá ma?", ru: "Спасибо! А чай можно?" },
        { speaker: "Б", zh: "好，这是杯子。", py: "hǎo, zhè shì bēizi.", ru: "Вот, это чашка." },
      ],
      self: [
        { speaker: "А", zh: "你妈妈喝茶吗？", py: "nǐ māma hē chá ma?", ru: "Мама пьёт чай?" },
        { speaker: "Б", zh: "她喜欢喝茶。", py: "tā xǐhuan hē chá.", ru: "Она любит чай." },
        { speaker: "А", zh: "我给我妈妈牛奶。", py: "wǒ gěi wǒ māma niúnǎi.", ru: "Я дам маме молока." },
        { speaker: "Б", zh: "她爱喝牛奶。", py: "tā ài hē niúnǎi.", ru: "Она обожает молоко." },
      ],
    },
    listening: [
      { audio_zh: "可以", py: "kěyǐ", options_ru: ["Можно", "Давать", "Пить", "Чашка"], correct_index: 0 },
      { audio_zh: "杯子", py: "bēizi", options_ru: ["Чашка", "Чай", "Вода", "Можно"], correct_index: 0 },
      { audio_zh: "喝", py: "hē", options_ru: ["Пить", "Есть", "Чашка", "Молоко"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Мне можно (пить)?»", tokens: ["我", "可以", "喝", "吗"], answer: ["我", "可以", "喝", "吗"], g: "g13a1" },
      { prompt_ru: "«Я отпью немного»", tokens: ["我", "现在", "喝", "一下"], answer: ["我", "现在", "喝", "一下"], g: "g13a2" },
      { prompt_ru: "«Мне можно пить молоко?»", tokens: ["我", "可以", "喝", "牛奶"], answer: ["我", "可以", "喝", "牛奶"], g: "g13a1" },
    ],
    homework: [
      { ru: "Мне можно (пить)?", expected_zh: "我可以喝吗", expected_py: "wǒ kěyǐ hē ma" },
      { ru: "Дайте мне воды.", expected_zh: "给我水", expected_py: "gěi wǒ shuǐ" },
      { ru: "Я попробую выпить немного.", expected_zh: "我喝一下", expected_py: "wǒ hē yíxià" },
    ],
    grammarEx: [
      { id: "g13a1", correct: "我可以喝茶吗", wrong: ["我可以喝茶吗吗", "喝茶我可以吗", "我喝茶可以吗"] },
      { id: "g13a2", correct: "我喝一下", wrong: ["一下我喝", "喝我一下", "一下喝我"] },
    ],
  },

  L13b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你早饭吃什么？", py: "nǐ zǎofàn chī shénme?", ru: "Что ты ешь на завтрак?" },
        { speaker: "Б", zh: "我早饭吃包子。", py: "wǒ zǎofàn chī bāozi.", ru: "На завтрак баоцзы." },
        { speaker: "А", zh: "你可以给我面包吗？", py: "nǐ kěyǐ gěi wǒ miànbāo ma?", ru: "Можно мне хлеба?" },
        { speaker: "Б", zh: "可以，给你面包。", py: "kěyǐ, gěi nǐ miànbāo.", ru: "Держи хлеб." },
      ],
      work: [
        { speaker: "А", zh: "你午饭做什么？", py: "nǐ wǔfàn zuò shénme?", ru: "Что ты готовишь на обед?" },
        { speaker: "Б", zh: "我做饭，我做饭很好吃。", py: "wǒ zuò fàn, wǒ zuò fàn hěn hǎochī.", ru: "Готовлю, и получается вкусно." },
        { speaker: "А", zh: "你晚饭吃饺子吗？", py: "nǐ wǎnfàn chī jiǎozi ma?", ru: "На ужин пельмени?" },
        { speaker: "Б", zh: "是，我爱吃饺子。", py: "shì, wǒ ài chī jiǎozi.", ru: "Да, обожать пельмени." },
      ],
      study: [
        { speaker: "А", zh: "你晚饭吃米饭吗？", py: "nǐ wǎnfàn chī mǐfàn ma?", ru: "На ужин — рис?" },
        { speaker: "Б", zh: "我晚饭吃米饭。", py: "wǒ wǎnfàn chī mǐfàn.", ru: "На ужин рис." },
        { speaker: "А", zh: "你吃鸡蛋吗？", py: "nǐ chī jīdàn ma?", ru: "Ешь яйца?" },
        { speaker: "Б", zh: "我吃鸡蛋，我吃菜。", py: "wǒ chī jīdàn, wǒ chī cài.", ru: "Яйца ем, овощи ем." },
      ],
      self: [
        { speaker: "А", zh: "你妈妈做饭吗？", py: "nǐ māma zuò fàn ma?", ru: "Мама готовит?" },
        { speaker: "Б", zh: "是，她做饭。", py: "shì, tā zuò fàn.", ru: "Да, готовит." },
        { speaker: "А", zh: "给我两个饺子吧。", py: "gěi wǒ liǎng gè jiǎozi ba.", ru: "Дай мне два пельменя." },
        { speaker: "Б", zh: "好，给你两个饺子。", py: "hǎo, gěi nǐ liǎng gè jiǎozi.", ru: "Держи два пельменя." },
      ],
    },
    listening: [
      { audio_zh: "吃", py: "chī", options_ru: ["Есть", "Делать", "Готовить еду", "Еда/рис"], correct_index: 0 },
      { audio_zh: "做饭", py: "zuò fàn", options_ru: ["Готовить (еду)", "Ужин", "Хлеб", "Есть"], correct_index: 0 },
      { audio_zh: "饺子", py: "jiǎozi", options_ru: ["Пельмени", "Баоцзы", "Лапша", "Яйцо"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Дай мне два пельменя»", tokens: ["给", "我", "两", "个", "饺子"], answer: ["给", "我", "两", "个", "饺子"], g: "g13b1" },
      { prompt_ru: "«Дай ей, пожалуйста, хлеба»", tokens: ["请", "给", "她", "面包"], answer: ["请", "给", "她", "面包"], g: "g13b1" },
      { prompt_ru: "«Я хочу есть лапшу»", tokens: ["我", "想", "吃", "面条儿"], answer: ["我", "想", "吃", "面条儿"], g: "g13b1" },
    ],
    homework: [
      { ru: "На обед я ем пельмени.", expected_zh: "我午饭吃饺子", expected_py: "wǒ wǔfàn chī jiǎozi" },
      { ru: "Моя мама готовит.", expected_zh: "我妈妈做饭", expected_py: "wǒ māma zuò fàn" },
      { ru: "Дайте мне два куска хлеба.", expected_zh: "给我两个面包", expected_py: "gěi wǒ liǎng gè miànbāo" },
    ],
    grammarEx: [
      { id: "g13b1", correct: "给我两个饺子", wrong: ["我两个饺子给", "两个饺子给我", "我给饺子两个"] },
    ],
  },

  L14a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你坐出租车吗？", py: "nǐ zuò chūzūchē ma?", ru: "Ты едешь на такси?" },
        { speaker: "Б", zh: "是，我坐了出租车。", py: "shì, wǒ zuò le chūzūchē.", ru: "Да, я поехала на такси." },
        { speaker: "А", zh: "你坐飞机吗？", py: "nǐ zuò fēijī ma?", ru: "А самолётом?" },
        { speaker: "Б", zh: "我也坐飞机。", py: "wǒ yě zuò fēijī.", ru: "Я тоже на самолёте." },
      ],
      work: [
        { speaker: "А", zh: "你早上开车吗？", py: "nǐ zǎoshang kāi chē ma?", ru: "Ты утром водишь машину?" },
        { speaker: "Б", zh: "是，我开车。", py: "shì, wǒ kāi chē.", ru: "Да, водижу." },
        { speaker: "А", zh: "你昨天看了三本书吗？", py: "nǐ zuótiān kàn le sān běn shū ma?", ru: "Ты вчера прочитал три книги?" },
        { speaker: "Б", zh: "不，我看了一本书。", py: "bù, wǒ kàn le yì běn shū.", ru: "Нет, одну." },
      ],
      study: [
        { speaker: "А", zh: "你昨天看了什么书？", py: "nǐ zuótiān kàn le shénme shū?", ru: "Какие книги ты вчера читал?" },
        { speaker: "Б", zh: "我看了一本汉语书。", py: "wǒ kàn le yì běn Hànyǔ shū.", ru: "Одну китайскую." },
        { speaker: "А", zh: "你上课吗？", py: "nǐ shàngkè ma?", ru: "Ты на занятии?" },
        { speaker: "Б", zh: "是，我今天上了课。", py: "shì, wǒ jīntiān shàng le kè.", ru: "Да, сегодня занимался." },
      ],
      self: [
        { speaker: "А", zh: "你昨天看书了吗？", py: "nǐ zuótiān kàn shū le ma?", ru: "Ты вчера читал?" },
        { speaker: "Б", zh: "我看了两本书。", py: "wǒ kàn le liǎng běn shū.", ru: "Две книги прочитал." },
        { speaker: "А", zh: "你开车吗？", py: "nǐ kāi chē ma?", ru: "Ты водишь машину?" },
        { speaker: "Б", zh: "我不开车，我坐出租车。", py: "wǒ bù kāi chē, wǒ zuò chūzūchē.", ru: "Нет, езжу на такси." },
      ],
    },
    listening: [
      { audio_zh: "看", py: "kàn", options_ru: ["Смотреть/читать", "Сидеть/ехать", "Машина", "Открывать"], correct_index: 0 },
      { audio_zh: "出租车", py: "chūzūchē", options_ru: ["Такси", "Поезд", "Самолёт", "Машина"], correct_index: 0 },
      { audio_zh: "火车", py: "huǒchē", options_ru: ["Поезд", "Такси", "Самолёт", "Смотреть"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Я прочитал(а) одну книгу»", tokens: ["我", "看", "了", "一", "本", "书"], answer: ["我", "看", "了", "一", "本", "书"], g: "g14a1" },
      { prompt_ru: "«Я поехал(а) на поезде»", tokens: ["我", "坐", "了", "火车"], answer: ["我", "坐", "了", "火车"], g: "g14a1" },
      { prompt_ru: "«Завтра я буду водить машину»", tokens: ["我", "明天", "开", "车"], answer: ["我", "明天", "开", "车"], g: "g14a2" },
    ],
    homework: [
      { ru: "Я поехал(а) на такси.", expected_zh: "我坐了出租车", expected_py: "wǒ zuò le chūzūchē" },
      { ru: "Он водит машину?", expected_zh: "他开车吗", expected_py: "tā kāi chē ma" },
      { ru: "Я прочитал(а) две книги.", expected_zh: "我看两本书了", expected_py: "wǒ kàn liǎng běn shū le" },
    ],
    grammarEx: [
      { id: "g14a1", correct: "我看了三本书", wrong: ["我看三本了书", "了我看三本书", "我看书了三本"] },
      { id: "g14a2", correct: "我坐出租车", wrong: ["我出租车坐", "坐我出租车", "出租车我坐"] },
    ],
  },

  L14b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你们都来了吗？", py: "nǐmen dōu lái le ma?", ru: "Вы все пришли?" },
        { speaker: "Б", zh: "是，我们都到了。", py: "shì, wǒmen dōu dào le.", ru: "Да, мы все на месте." },
        { speaker: "А", zh: "你明天去学校吗？", py: "nǐ míngtiān qù xuéxiào ma?", ru: "Ты завтра в школу?" },
        { speaker: "Б", zh: "是，我明天去学校。", py: "shì, wǒ míngtiān qù xuéxiào.", ru: "Да, завтра в школу." },
      ],
      work: [
        { speaker: "А", zh: "你们都工作吗？", py: "nǐmen dōu gōngzuò ma?", ru: "Вы все работаете?" },
        { speaker: "Б", zh: "我们都工作。", py: "wǒmen dōu gōngzuò.", ru: "Мы все работаем." },
        { speaker: "А", zh: "你八点去工作吗？", py: "nǐ bā diǎn qù gōngzuò ma?", ru: "Ты в восемь на работу?" },
        { speaker: "Б", zh: "不，我九点去。", py: "bù, wǒ jiǔ diǎn qù.", ru: "Нет, в девять." },
      ],
      study: [
        { speaker: "А", zh: "你的同学都来了吗？", py: "nǐ de tóngxué dōu lái le ma?", ru: "Все твои однокурсники пришли?" },
        { speaker: "Б", zh: "是，我们都到了。", py: "shì, wǒmen dōu dào le.", ru: "Да, мы все на месте." },
        { speaker: "А", zh: "你几点来？", py: "nǐ jǐ diǎn lái?", ru: "Во сколько придёшь?" },
        { speaker: "Б", zh: "我八点到。", py: "wǒ bā diǎn dào.", ru: "Приду в восемь." },
      ],
      self: [
        { speaker: "А", zh: "你女儿来了吗？", py: "nǐ nǚ'ér lái le ma?", ru: "Дочь пришла?" },
        { speaker: "Б", zh: "来了，我儿子也来了。", py: "lái le, wǒ érzi yě lái le.", ru: "Пришла, сын тоже." },
        { speaker: "А", zh: "你明天去吗？", py: "nǐ míngtiān qù ma?", ru: "Ты завтра пойдёшь?" },
        { speaker: "Б", zh: "是，我们明天去。", py: "shì, wǒmen míngtiān qù.", ru: "Да, пойдём завтра." },
      ],
    },
    listening: [
      { audio_zh: "都", py: "dōu", options_ru: ["Все/оба", "Прибывать", "Приходить", "Идти/ехать"], correct_index: 0 },
      { audio_zh: "来", py: "lái", options_ru: ["Приходить", "Прибывать", "Идти/ехать", "Все"], correct_index: 0 },
      { audio_zh: "去", py: "qù", options_ru: ["Идти/ехать", "Приходить", "Все", "Прибывать"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Вы все пришли?»", tokens: ["你们", "都", "来", "吗"], answer: ["你们", "都", "来", "吗"], g: "g14b1" },
      { prompt_ru: "«Мы все на месте»", tokens: ["我们", "都", "到", "了"], answer: ["我们", "都", "到", "了"], g: "g14b1" },
      { prompt_ru: "«Вы все идёте?»", tokens: ["你", "们", "都", "去", "吗"], answer: ["你", "们", "都", "去", "吗"], g: "g14b1" },
    ],
    homework: [
      { ru: "Вы все пришли?", expected_zh: "你们都来了吗", expected_py: "nǐmen dōu lái le ma" },
      { ru: "Я в восемь иду в школу.", expected_zh: "我八点去学校", expected_py: "wǒ bā diǎn qù xuéxiào" },
      { ru: "Мы все на месте.", expected_zh: "我们都到了", expected_py: "wǒmen dōu dào le" },
    ],
    grammarEx: [
      { id: "g14b1", correct: "我们都到了", wrong: ["我们到了都", "都我们到了", "我们到了都了"] },
    ],
  },

  L15a: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你还在这儿吗？", py: "nǐ hái zài zhèr ma?", ru: "Ты ещё здесь?" },
        { speaker: "Б", zh: "是，我还在这儿。", py: "shì, wǒ hái zài zhèr.", ru: "Да, я ещё здесь." },
        { speaker: "А", zh: "你和你的朋友坐飞机吗？", py: "nǐ hé nǐ de péngyou zuò fēijī ma?", ru: "Вы с другом на самолёте?" },
        { speaker: "Б", zh: "是，我们坐飞机。", py: "shì, wǒmen zuò fēijī.", ru: "Да, мы на самолёте." },
      ],
      work: [
        { speaker: "А", zh: "你和你的朋友工作吗？", py: "nǐ hé nǐ de péngyou gōngzuò ma?", ru: "Вы с другом работаете?" },
        { speaker: "Б", zh: "是，我和我的朋友工作。", py: "shì, wǒ hé wǒ de péngyou gōngzuò.", ru: "Да, мы с другом работаем." },
        { speaker: "А", zh: "你还在这儿工作吗？", py: "nǐ hái zài zhèr gōngzuò ma?", ru: "Ты ещё здесь работаешь?" },
        { speaker: "Б", zh: "是，我还在这儿工作。", py: "shì, wǒ hái zài zhèr gōngzuò.", ru: "Да, ещё здесь." },
      ],
      study: [
        { speaker: "А", zh: "你和你同学学习吗？", py: "nǐ hé nǐ tóngxué xuéxí ma?", ru: "Вы с однокурсником учитесь?" },
        { speaker: "Б", zh: "是，我和我同学学习。", py: "shì, wǒ hé wǒ tóngxué xuéxí.", ru: "Да, мы с ним учимся." },
        { speaker: "А", zh: "你还在这儿学习吗？", py: "nǐ hái zài zhèr xuéxí ma?", ru: "Ты ещё здесь учишься?" },
        { speaker: "Б", zh: "是，我还在这儿学习。", py: "shì, wǒ hái zài zhèr xuéxí.", ru: "Да, ещё здесь." },
      ],
      self: [
        { speaker: "А", zh: "你和你的朋友读书吗？", py: "nǐ hé nǐ de péngyou dúshū ma?", ru: "Вы с другом читаете?" },
        { speaker: "Б", zh: "是，我和我的朋友读书。", py: "shì, wǒ hé wǒ de péngyou dúshū.", ru: "Да, мы с ним читаем." },
        { speaker: "А", zh: "你还在这儿吗？", py: "nǐ hái zài zhèr ma?", ru: "Ты ещё здесь?" },
        { speaker: "Б", zh: "不，我在家里。", py: "bù, wǒ zài jiālǐ.", ru: "Нет, я дома." },
      ],
    },
    listening: [
      { audio_zh: "还", py: "hái", options_ru: ["Ещё/всё ещё", "И/с", "Снова (ещё раз)", "Видеться (прощание)"], correct_index: 0 },
      { audio_zh: "和", py: "hé", options_ru: ["И/с", "Ещё", "Снова (ещё раз)", "Правильный"], correct_index: 0 },
      { audio_zh: "再", py: "zài", options_ru: ["Снова/ещё раз", "Ещё (к тому же)", "И (соединитель)", "Смотреть"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Ты ещё здесь?»", tokens: ["你", "还", "在", "这里", "吗"], answer: ["你", "还", "在", "这里", "吗"], g: "g15a1" },
      { prompt_ru: "«Я и мой друг учусь»", tokens: ["我", "和", "我", "的", "朋友", "学习"], answer: ["我", "和", "我", "的", "朋友", "学习"], g: "g15a1" },
      { prompt_ru: "«До связи (ещё встретимся)»", tokens: ["我", "们", "再", "见", "吧"], answer: ["我", "们", "再", "见", "吧"], g: "g15a1" },
    ],
    homework: [
      { ru: "Ты ещё здесь?", expected_zh: "你还在这儿吗", expected_py: "nǐ hái zài zhèr ma" },
      { ru: "Я с однокурсником учусь.", expected_zh: "我和我的同学学习", expected_py: "wǒ hé wǒ de tóngxué xuéxí" },
      { ru: "До связи!", expected_zh: "再见", expected_py: "zàijiàn" },
    ],
    grammarEx: [
      { id: "g15a1", correct: "我还在学校", wrong: ["我还学校在", "在还学校我", "学校我还再"] },
    ],
  },

  L15b: {
    dialogue: {
      travel: [
        { speaker: "А", zh: "你坐飞机吗？", py: "nǐ zuò fēijī ma?", ru: "Ты на самолёте?" },
        { speaker: "Б", zh: "是，我坐飞机，我的朋友也坐飞机。", py: "shì, wǒ zuò fēijī, wǒ de péngyou yě zuò fēijī.", ru: "Да, я на самолёте, и друг тоже." },
        { speaker: "А", zh: "你还在这儿吗？", py: "nǐ hái zài zhèr ma?", ru: "Ты ещё здесь?" },
        { speaker: "Б", zh: "是，我还在这儿。", py: "shì, wǒ hái zài zhèr.", ru: "Да, ещё здесь." },
      ],
      work: [
        { speaker: "А", zh: "你们都工作吗？", py: "nǐmen dōu gōngzuò ma?", ru: "Вы все работаете?" },
        { speaker: "Б", zh: "是，我工作，我的朋友也工作。", py: "shì, wǒ gōngzuò, wǒ de péngyou yě gōngzuò.", ru: "Да, я работаю, и друг тоже." },
        { speaker: "А", zh: "你们都对吗？", py: "nǐmen dōu duì ma?", ru: "Вы все правы?" },
        { speaker: "Б", zh: "是，我们都对。", py: "shì, wǒmen dōu duì.", ru: "Да, мы все правы." },
      ],
      study: [
        { speaker: "А", zh: "你昨天见你的朋友了吗？", py: "nǐ zuótiān jiàn nǐ de péngyou le ma?", ru: "Ты вчера виделся с другом?" },
        { speaker: "Б", zh: "见了，我和我的朋友学习。", py: "jiàn le, wǒ hé wǒ de péngyou xuéxí.", ru: "Да, и мы вместе учились." },
        { speaker: "А", zh: "他也在学校吗？", py: "tā yě zài xuéxiào ma?", ru: "Он тоже в школе?" },
        { speaker: "Б", zh: "是，我和他都在学校。", py: "shì, wǒ hé tā dōu zài xuéxiào.", ru: "Да, мы оба в школе." },
      ],
      self: [
        { speaker: "А", zh: "你女儿坐飞机吗？", py: "nǐ nǚ'ér zuò fēijī ma?", ru: "Дочь на самолёте?" },
        { speaker: "Б", zh: "是，我女儿坐飞机，我的儿子也坐飞机。", py: "shì, wǒ nǚ'ér zuò fēijī, wǒ érzi yě zuò fēijī.", ru: "Да, дочь на самолёте, и сын тоже." },
        { speaker: "А", zh: "你看见他们了吗？", py: "nǐ kànjiàn tāmen le ma?", ru: "Ты их видел?" },
        { speaker: "Б", zh: "看见了，我也见了他们。", py: "kànjiàn le, wǒ yě jiàn le tāmen.", ru: "Видел, и я виделся с ними." },
      ],
    },
    listening: [
      { audio_zh: "坐", py: "zuò", options_ru: ["Сидеть/ехать", "Самолёт", "Правильный", "Встретиться"], correct_index: 0 },
      { audio_zh: "飞机", py: "fēijī", options_ru: ["Самолёт", "Сидеть/ехать", "Встретиться", "Ещё"], correct_index: 0 },
      { audio_zh: "对", py: "duì", options_ru: ["Правильный", "Сидеть/ехать", "Самолёт", "Ещё"], correct_index: 0 },
    ],
    builder: [
      { prompt_ru: "«Я на самолёте, ты тоже (на самолёте)»", tokens: ["我", "坐", "飞机", "你", "也", "坐"], answer: ["我", "坐", "飞机", "你", "也", "坐"], g: "g15b1" },
      { prompt_ru: "«Я права, она тоже права»", tokens: ["我", "对", "她", "也", "对"], answer: ["我", "对", "她", "也", "对"], g: "g15b1" },
      { prompt_ru: "«Я тоже на самолёте»", tokens: ["我", "也", "坐", "飞机"], answer: ["我", "也", "坐", "飞机"], g: "g15b1" },
    ],
    homework: [
      { ru: "Я на самолёте, и мой друг тоже на самолёте.", expected_zh: "我坐飞机，我的朋友也坐飞机", expected_py: "wǒ zuò fēijī, wǒ de péngyou yě zuò fēijī" },
      { ru: "Вы все правы?", expected_zh: "你们都对吗", expected_py: "nǐmen dōu duì ma" },
      { ru: "Я ещё здесь.", expected_zh: "我还在这儿", expected_py: "wǒ hái zài zhèr" },
    ],
    grammarEx: [
      { id: "g15b1", correct: "我坐飞机，你也坐飞机", wrong: ["我坐飞机你也，坐飞机", "飞机我坐，你也坐", "我坐飞机，也你坐飞机"] },
    ],
  },
};

// Индекс примеров грамматики: grammarId -> {correct, wrong[]}
export const GRAMMAR_EX: Record<string, GrammarEx> = {};
for (const m of MICRO) {
  const c = CONTENT[m.id];
  if (!c) continue;
  for (const g of c.grammarEx) GRAMMAR_EX[g.id] = g;
}

// Платсмент: 5 детерминированных слов из L01–L04
export const PLACEMENT_WORDS: string[] = ["你好", "谢谢", "我们", "老师", "有"];

// Тона: пиньинь-силабы для аудиотренажёра (тоны 1–4)
export const TONE_PY: string[] = ["mā", "má", "mǎ", "mà"];
// Иероглифы для TTS (все читаются как «ма» в тонах 1–4) — пиньинь TTS озвучивает некорректно
export const TONE_ZH: string[] = ["妈", "麻", "马", "骂"];
