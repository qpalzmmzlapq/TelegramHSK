// src/data/bot/lessons_content.ts — контент упражнений для всех 30 микро-уроков.
// ЖЁСТКО: только лексика/грамматика из allowedUpTo(microId); пиньинь с тонами.
import { MICRO } from "./curriculum.js";

export type Goal = "travel" | "work" | "study" | "self";
export const GOALS: Goal[] = ["travel", "work", "study", "self"];

export interface DialogueLine { speaker: string; zh: string; py: string; ru: string; }
export interface BuilderItem { prompt_ru: string; tokens: string[]; answer: string[]; g: string; }
export interface GrammarEx { id: string; correct: string; wrong: string[]; }
export interface SelfItem { q_ru: string; q_zh: string; a_zh: string; a_ru: string; }

export interface MicroContent {
  situation: string;
  dialogue: Record<Goal, DialogueLine[]>;
  builder: BuilderItem[];
  self: SelfItem;
  grammarEx: GrammarEx[];
}

export const CONTENT: Record<string, MicroContent> = {

  L01a: {
    situation: "Ты встречаешь нового человека и здороваешься по-китайски.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "Б", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "А", zh: "谢谢！", py: "xièxie!", ru: "Спасибо!" },
        { speaker: "Б", zh: "不客气。", py: "bú kèqi.", ru: "Не за что." },
        { speaker: "А", zh: "对不起！", py: "duìbuqǐ!", ru: "Извините!" },
        { speaker: "Б", zh: "没关系。再见！", py: "méi guānxi. zàijiàn!", ru: "Ничего страшного. До свидания!" },
      ],
      work: [
        { speaker: "А", zh: "你好！请！", py: "nǐ hǎo! qǐng!", ru: "Привет! Пожалуйста!" },
        { speaker: "Б", zh: "谢谢！", py: "xièxie!", ru: "Спасибо!" },
        { speaker: "А", zh: "不客气。", py: "bú kèqi.", ru: "Не за что." },
        { speaker: "Б", zh: "对不起！", py: "duìbuqǐ!", ru: "Извините!" },
        { speaker: "А", zh: "没关系。", py: "méi guānxi.", ru: "Ничего страшного." },
        { speaker: "Б", zh: "再见！", py: "zàijiàn!", ru: "До свидания!" },
      ],
      study: [
        { speaker: "А", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "Б", zh: "你好！谢谢！", py: "nǐ hǎo! xièxie!", ru: "Привет! Спасибо!" },
        { speaker: "А", zh: "不客气。", py: "bú kèqi.", ru: "Не за что." },
        { speaker: "Б", zh: "对不起！", py: "duìbuqǐ!", ru: "Извините!" },
        { speaker: "А", zh: "没关系。", py: "méi guānxi.", ru: "Ничего страшного." },
        { speaker: "Б", zh: "再见！", py: "zàijiàn!", ru: "До свидания!" },
      ],
      self: [
        { speaker: "А", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "Б", zh: "你好！", py: "nǐ hǎo!", ru: "Привет!" },
        { speaker: "А", zh: "请！谢谢！", py: "qǐng! xièxie!", ru: "Пожалуйста! Спасибо!" },
        { speaker: "Б", zh: "不客气。", py: "bú kèqi.", ru: "Не за что." },
        { speaker: "А", zh: "对不起！", py: "duìbuqǐ!", ru: "Извините!" },
        { speaker: "Б", zh: "没关系。再见！", py: "méi guānxi. zàijiàn!", ru: "Ничего страшного. До свидания!" },
      ],
    },
    builder: [
      { prompt_ru: "Приветствие: привет, спасибо, не за что, до свидания", tokens: ["你好", "谢谢", "不客气", "再见"], answer: ["你好", "谢谢", "不客气", "再见"], g: "g01a1" },
      { prompt_ru: "Извинение: извини, ничего, хорошо, пожалуйста", tokens: ["对不起", "没关系", "好", "请"], answer: ["对不起", "没关系", "好", "请"], g: "g01a1" },
      { prompt_ru: "Вежливость: привет, спасибо, извини, до свидания", tokens: ["你好", "谢谢", "对不起", "再见"], answer: ["你好", "谢谢", "对不起", "再见"], g: "g01a1" },
    ],
    self: { q_ru: "Поздоровайся со мной по-китайски", q_zh: "你好", a_zh: "你好", a_ru: "Привет!" },
    grammarEx: [
      { id: "g01a1", correct: "nǐ hǎo", wrong: ["ni hao", "nǐ hao", "ní hǎo"] },
    ],
  },

  L01b: {
    situation: "Ты спрашиваешь у друга, как у него дела.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "Ты в порядке?" },
        { speaker: "Б", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
        { speaker: "А", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "А ты как?" },
        { speaker: "Б", zh: "不，好！", py: "bù, hǎo!", ru: "Нет, хорошо!" },
        { speaker: "А", zh: "好吧。再见！", py: "hǎo ba. zàijiàn!", ru: "Ладно. До свидания!" },
      ],
      work: [
        { speaker: "А", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "Как дела?" },
        { speaker: "Б", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
        { speaker: "А", zh: "不客气。", py: "bú kèqi.", ru: "Не за что." },
        { speaker: "Б", zh: "再见吧！", py: "zàijiàn ba!", ru: "До свидания!" },
      ],
      study: [
        { speaker: "А", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "Ты в порядке?" },
        { speaker: "Б", zh: "好！", py: "hǎo!", ru: "Хорошо!" },
        { speaker: "А", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "А ты?" },
        { speaker: "Б", zh: "不，好！谢谢！", py: "bù, hǎo! xièxie!", ru: "Нет, хорошо! Спасибо!" },
        { speaker: "А", zh: "好吧。再见！", py: "hǎo ba. zàijiàn!", ru: "Ладно. До свидания!" },
      ],
      self: [
        { speaker: "А", zh: "你好吗？", py: "nǐ hǎo ma?", ru: "Как дела?" },
        { speaker: "Б", zh: "好，谢谢！", py: "hǎo, xièxie!", ru: "Хорошо, спасибо!" },
        { speaker: "А", zh: "不客气。", py: "bú kèqi.", ru: "Не за что." },
        { speaker: "Б", zh: "好吧。再见吧！", py: "hǎo ba. zàijiàn ba!", ru: "Ладно. До свидания!" },
      ],
    },
    builder: [
      { prompt_ru: "«Ты в порядке?» — вопрос с 吗", tokens: ["你", "好", "吗"], answer: ["你", "好", "吗"], g: "g01b1" },
      { prompt_ru: "«Ладно, до свидания» — мягкое 吧", tokens: ["好", "吧", "再见"], answer: ["好", "吧", "再见"], g: "g01b2" },
      { prompt_ru: "«Не, хорошо — спасибо!»", tokens: ["不", "好", "谢谢"], answer: ["不", "好", "谢谢"], g: "g01b1" },
    ],
    self: { q_ru: "Спроси меня, как дела", q_zh: "你好吗", a_zh: "你好吗？", a_ru: "Как дела?" },
    grammarEx: [
      { id: "g01b1", correct: "你好吗", wrong: ["吗你好", "你好吗吗", "不你好吗"] },
      { id: "g01b2", correct: "好吧", wrong: ["吧好", "好吧吗", "好吧吧"] },
    ],
  },

  L02a: {
    situation: "Ты рассказываешь о себе и друзьях.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "大家好！", py: "dàjiā hǎo!", ru: "Всем привет!" },
        { speaker: "Б", zh: "我们好！", py: "wǒmen hǎo!", ru: "Мы в порядке!" },
        { speaker: "А", zh: "他好吗？", py: "tā hǎo ma?", ru: "Он в порядке?" },
        { speaker: "Б", zh: "他好。", py: "tā hǎo.", ru: "Он хорошо." },
        { speaker: "А", zh: "她好吗？", py: "tā hǎo ma?", ru: "А она?" },
        { speaker: "Б", zh: "她好。他们好！", py: "tā hǎo. tāmen hǎo!", ru: "Она хорошо. Они хорошо!" },
      ],
      work: [
        { speaker: "А", zh: "大家好！", py: "dàjiā hǎo!", ru: "Всем привет!" },
        { speaker: "Б", zh: "我们好！", py: "wǒmen hǎo!", ru: "Мы в порядке!" },
        { speaker: "А", zh: "他们好吗？", py: "tāmen hǎo ma?", ru: "Они в порядке?" },
        { speaker: "Б", zh: "他们好。", py: "tāmen hǎo.", ru: "Они хорошо." },
        { speaker: "А", zh: "谢谢！", py: "xièxie!", ru: "Спасибо!" },
        { speaker: "Б", zh: "不客气！", py: "bú kèqi!", ru: "Не за что!" },
      ],
      study: [
        { speaker: "А", zh: "大家好！", py: "dàjiā hǎo!", ru: "Всем привет!" },
        { speaker: "Б", zh: "我们好，谢谢！", py: "wǒmen hǎo, xièxie!", ru: "Мы хорошо, спасибо!" },
        { speaker: "А", zh: "他好吗？", py: "tā hǎo ma?", ru: "Он в порядке?" },
        { speaker: "Б", zh: "他好。她好。", py: "tā hǎo. tā hǎo.", ru: "Он хорошо. Она хорошо." },
        { speaker: "А", zh: "好，再见！", py: "hǎo, zàijiàn!", ru: "Хорошо, до свидания!" },
      ],
      self: [
        { speaker: "А", zh: "大家好！", py: "dàjiā hǎo!", ru: "Всем привет!" },
        { speaker: "Б", zh: "你好，我们好！", py: "nǐ hǎo, wǒmen hǎo!", ru: "Привет, мы хорошо!" },
        { speaker: "А", zh: "他好吗？", py: "tā hǎo ma?", ru: "Он в порядке?" },
        { speaker: "Б", zh: "他好。她好。他们好！", py: "tā hǎo. tā hǎo. tāmen hǎo!", ru: "Он хорошо. Она хорошо. Они хорошо!" },
      ],
    },
    builder: [
      { prompt_ru: "«Все в порядке?»", tokens: ["大家", "好", "吗"], answer: ["大家", "好", "吗"], g: "g02a1" },
      { prompt_ru: "«Он хорошо, она хорошо»", tokens: ["他", "好", "她", "好"], answer: ["他", "好", "她", "好"], g: "g02a1" },
      { prompt_ru: "«Мы хорошо — спасибо!»", tokens: ["我们", "好", "谢谢"], answer: ["我们", "好", "谢谢"], g: "g02a1" },
    ],
    self: { q_ru: "Скажи «мы в порядке»", q_zh: "我们好", a_zh: "我们好", a_ru: "Мы в порядке" },
    grammarEx: [
      { id: "g02a1", correct: "大家好", wrong: ["们大家", "大家们", "我们好们"] },
    ],
  },

  L02b: {
    situation: "Ты знакомишься с человеком и спрашиваешь его имя.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你好！你叫什么名字？", py: "nǐ hǎo! nǐ jiào shénme míngzi?", ru: "Привет! Как тебя зовут?" },
        { speaker: "Б", zh: "你认识我吗？", py: "nǐ rènshi wǒ ma?", ru: "Ты меня знаешь?" },
        { speaker: "А", zh: "认识！很高兴认识你。", py: "rènshi! hěn gāoxìng rènshi nǐ.", ru: "Знаю! Очень приятно познакомиться." },
        { speaker: "Б", zh: "我也很高兴！", py: "wǒ yě hěn gāoxìng!", ru: "Мне тоже очень приятно!" },
      ],
      work: [
        { speaker: "А", zh: "你好！谁？", py: "nǐ hǎo! shéi?", ru: "Привет! Кто?" },
        { speaker: "Б", zh: "你叫什么名字？", py: "nǐ jiào shénme míngzi?", ru: "Как тебя зовут?" },
        { speaker: "А", zh: "你认识我吗？", py: "nǐ rènshi wǒ ma?", ru: "Ты меня знаешь?" },
        { speaker: "Б", zh: "认识！很高兴！", py: "rènshi! hěn gāoxìng!", ru: "Знаю! Очень приятно!" },
      ],
      study: [
        { speaker: "А", zh: "你叫什么名字？", py: "nǐ jiào shénme míngzi?", ru: "Как тебя зовут?" },
        { speaker: "Б", zh: "你认识我吗？", py: "nǐ rènshi wǒ ma?", ru: "Ты меня знаешь?" },
        { speaker: "А", zh: "认识！很高兴认识你。", py: "rènshi! hěn gāoxìng rènshi nǐ.", ru: "Знаю! Очень приятно." },
        { speaker: "Б", zh: "我也很高兴。", py: "wǒ yě hěn gāoxìng.", ru: "Мне тоже приятно." },
      ],
      self: [
        { speaker: "А", zh: "你叫什么名字？", py: "nǐ jiào shénme míngzi?", ru: "Как тебя зовут?" },
        { speaker: "Б", zh: "你认识我吗？", py: "nǐ rènshi wǒ ma?", ru: "Ты меня знаешь?" },
        { speaker: "А", zh: "认识！很高兴！", py: "rènshi! hěn gāoxìng!", ru: "Знаю! Очень приятно!" },
        { speaker: "Б", zh: "我也很高兴！", py: "wǒ yě hěn gāoxìng!", ru: "Мне тоже приятно!" },
      ],
    },
    builder: [
      { prompt_ru: "«Как тебя зовут?»", tokens: ["你", "叫", "什么", "名字"], answer: ["你", "叫", "什么", "名字"], g: "g02b1" },
      { prompt_ru: "«Очень приятно познакомиться»", tokens: ["很", "高兴", "认识", "你"], answer: ["很", "高兴", "认识", "你"], g: "g02b1" },
      { prompt_ru: "«Я тоже очень рад»", tokens: ["我", "也", "很", "高兴"], answer: ["我", "也", "很", "高兴"], g: "g02b1" },
    ],
    self: { q_ru: "Спроси, как меня зовут", q_zh: "你叫什么名字", a_zh: "你叫什么名字？", a_ru: "Как тебя зовут?" },
    grammarEx: [
      { id: "g02b1", correct: "很高兴认识你", wrong: ["认识很高兴你", "很认识你高兴", "高兴认识你很"] },
    ],
  },

  L03a: {
    situation: "Ты рассказываешь, кто ты и кто твои знакомые.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你是中国人吗？", py: "nǐ shì Zhōngguó rén ma?", ru: "Ты из Китая?" },
        { speaker: "Б", zh: "是，我是中国人。", py: "shì, wǒ shì Zhōngguó rén.", ru: "Да, я из Китая." },
        { speaker: "А", zh: "他是谁？", py: "tā shì shéi?", ru: "А он кто?" },
        { speaker: "Б", zh: "他是老师。", py: "tā shì lǎoshī.", ru: "Он учитель." },
        { speaker: "А", zh: "她是谁？", py: "tā shì shéi?", ru: "А она кто?" },
        { speaker: "Б", zh: "她是学生。他是男，她是女。", py: "tā shì xuésheng. tā shì nán, tā shì nǚ.", ru: "Она студентка. Он мужчина, она женщина." },
      ],
      work: [
        { speaker: "А", zh: "你好！你是谁？", py: "nǐ hǎo! nǐ shì shéi?", ru: "Привет! Кто ты?" },
        { speaker: "Б", zh: "我是老师。你是学生吗？", py: "wǒ shì lǎoshī. nǐ shì xuésheng ma?", ru: "Я учитель. А ты студент?" },
        { speaker: "А", zh: "是，我是学生。", py: "shì, wǒ shì xuésheng.", ru: "Да, я студент." },
        { speaker: "Б", zh: "他是谁？", py: "tā shì shéi?", ru: "А он кто?" },
        { speaker: "А", zh: "他是同学。", py: "tā shì tóngxué.", ru: "Он одноклассник." },
      ],
      study: [
        { speaker: "А", zh: "你是老师吗？", py: "nǐ shì lǎoshī ma?", ru: "Ты учитель?" },
        { speaker: "Б", zh: "不是，我是学生。", py: "bú shì, wǒ shì xuésheng.", ru: "Нет, я студент." },
        { speaker: "А", zh: "你是中国人吗？", py: "nǐ shì Zhōngguó rén ma?", ru: "Ты из Китая?" },
        { speaker: "Б", zh: "是，我是中国人。", py: "shì, wǒ shì Zhōngguó rén.", ru: "Да, я из Китая." },
      ],
      self: [
        { speaker: "А", zh: "你是中国人吗？", py: "nǐ shì Zhōngguó rén ma?", ru: "Ты из Китая?" },
        { speaker: "Б", zh: "是，我是学生。", py: "shì, wǒ shì xuésheng.", ru: "Да, я студент." },
        { speaker: "А", zh: "他是谁？", py: "tā shì shéi?", ru: "А он кто?" },
        { speaker: "Б", zh: "他是朋友。", py: "tā shì péngyou.", ru: "Он друг." },
        { speaker: "А", zh: "她是谁？", py: "tā shì shéi?", ru: "А она кто?" },
        { speaker: "Б", zh: "她是同学。", py: "tā shì tóngxué.", ru: "Она одноклассница." },
      ],
    },
    builder: [
      { prompt_ru: "«Я студент»", tokens: ["我", "是", "学生"], answer: ["我", "是", "学生"], g: "g03a1" },
      { prompt_ru: "«Ты мой друг»", tokens: ["你", "是", "我", "朋友"], answer: ["你", "是", "我", "朋友"], g: "g03a1" },
      { prompt_ru: "«Она учитель»", tokens: ["她", "是", "老师"], answer: ["她", "是", "老师"], g: "g03a1" },
    ],
    self: { q_ru: "Скажи, кто ты по профессии", q_zh: "我是学生", a_zh: "我是学生", a_ru: "Я студент" },
    grammarEx: [
      { id: "g03a1", correct: "我是老师", wrong: ["是我老师", "老师我是", "我是老师是"] },
    ],
  },

  L03b: {
    situation: "Ты спрашиваешь, кто чей друг или учитель.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你的老师是谁？", py: "nǐ de lǎoshī shì shéi?", ru: "Кто твой учитель?" },
        { speaker: "Б", zh: "他是我的老师，他是中国人。", py: "tā shì wǒ de lǎoshī, tā shì Zhōngguó rén.", ru: "Он мой учитель, он из Китая." },
        { speaker: "А", zh: "你的朋友是谁？", py: "nǐ de péngyou shì shéi?", ru: "Кто твой друг?" },
        { speaker: "Б", zh: "她是我的朋友。你哪里人？", py: "tā shì wǒ de péngyou. nǐ nǎlǐ rén?", ru: "Она мой друг. Откуда ты?" },
      ],
      work: [
        { speaker: "А", zh: "你的老师是谁？", py: "nǐ de lǎoshī shì shéi?", ru: "Кто твой учитель?" },
        { speaker: "Б", zh: "她是我的老师。", py: "tā shì wǒ de lǎoshī.", ru: "Она мой учитель." },
        { speaker: "А", zh: "你的同学是谁？", py: "nǐ de tóngxué shì shéi?", ru: "Кто твой одноклассник?" },
        { speaker: "Б", zh: "他是我的同学。", py: "tā shì wǒ de tóngxué.", ru: "Он мой одноклассник." },
      ],
      study: [
        { speaker: "А", zh: "你的名字是什么？", py: "nǐ de míngzi shì shénme?", ru: "Как твоё имя?" },
        { speaker: "Б", zh: "我的名字是...", py: "wǒ de míngzi shì...", ru: "Моё имя..." },
        { speaker: "А", zh: "你的老师是谁？", py: "nǐ de lǎoshī shì shéi?", ru: "Кто твой учитель?" },
        { speaker: "Б", zh: "他是我的老师。", py: "tā shì wǒ de lǎoshī.", ru: "Он мой учитель." },
      ],
      self: [
        { speaker: "А", zh: "你的朋友是谁？", py: "nǐ de péngyou shì shéi?", ru: "Кто твой друг?" },
        { speaker: "Б", zh: "她是我的朋友，她是学生。", py: "tā shì wǒ de péngyou, tā shì xuésheng.", ru: "Она мой друг, она студентка." },
        { speaker: "А", zh: "你的老师是谁？", py: "nǐ de lǎoshī shì shéi?", ru: "Кто твой учитель?" },
        { speaker: "Б", zh: "他是我的老师。", py: "tā shì wǒ de lǎoshī.", ru: "Он мой учитель." },
      ],
    },
    builder: [
      { prompt_ru: "«Как тебя зовут?»", tokens: ["你", "的", "名字", "是", "什么"], answer: ["你", "的", "名字", "是", "什么"], g: "g03b1" },
      { prompt_ru: "«Он мой учитель»", tokens: ["他", "是", "我", "的", "老师"], answer: ["他", "是", "我", "的", "老师"], g: "g03b1" },
      { prompt_ru: "«Ты в порядке?» — вопрос с 吗", tokens: ["你", "好", "吗"], answer: ["你", "好", "吗"], g: "g03b2" },
    ],
    self: { q_ru: "Скажи «это мой друг»", q_zh: "他是我的朋友", a_zh: "他是我的朋友", a_ru: "Он мой друг" },
    grammarEx: [
      { id: "g03b1", correct: "我的老师", wrong: ["老师我的", "我的老师是", "的我是老师"] },
      { id: "g03b2", correct: "你好吗", wrong: ["吗你好", "你好吗吗", "不你好吗"] },
    ],
  },

  L04a: {
    situation: "Ты показываешь другу фото своей семьи.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你有孩子吗？", py: "nǐ yǒu háizi ma?", ru: "У тебя есть дети?" },
        { speaker: "Б", zh: "有，我有孩子。", py: "yǒu, wǒ yǒu háizi.", ru: "Да, у меня есть дети." },
        { speaker: "А", zh: "你有爸爸吗？", py: "nǐ yǒu bàba ma?", ru: "У тебя есть папа?" },
        { speaker: "Б", zh: "有，我有爸爸。", py: "yǒu, wǒ yǒu bàba.", ru: "Да, у меня есть папа." },
        { speaker: "А", zh: "你的妈妈呢？", py: "nǐ de māma ne?", ru: "А твоя мама?" },
        { speaker: "Б", zh: "我有妈妈。", py: "wǒ yǒu māma.", ru: "У меня есть мама." },
      ],
      work: [
        { speaker: "А", zh: "你有孩子吗？", py: "nǐ yǒu háizi ma?", ru: "У тебя есть дети?" },
        { speaker: "Б", zh: "没有。", py: "méiyǒu.", ru: "Нет." },
        { speaker: "А", zh: "你有家吗？", py: "nǐ yǒu jiā ma?", ru: "У тебя есть семья?" },
        { speaker: "Б", zh: "有，我有家。我有两个孩子。", py: "yǒu, wǒ yǒu jiā. wǒ yǒu liǎng ge háizi.", ru: "Да, у меня есть семья. У меня двое детей." },
      ],
      study: [
        { speaker: "А", zh: "你有爸爸吗？", py: "nǐ yǒu bàba ma?", ru: "У тебя есть папа?" },
        { speaker: "Б", zh: "有。", py: "yǒu.", ru: "Да." },
        { speaker: "А", zh: "你的妈妈呢？", py: "nǐ de māma ne?", ru: "А твоя мама?" },
        { speaker: "Б", zh: "我有妈妈。", py: "wǒ yǒu māma.", ru: "У меня есть мама." },
      ],
      self: [
        { speaker: "А", zh: "你有家吗？", py: "nǐ yǒu jiā ma?", ru: "У тебя есть семья?" },
        { speaker: "Б", zh: "有，我有家。", py: "yǒu, wǒ yǒu jiā.", ru: "Да, у меня есть семья." },
        { speaker: "А", zh: "你有孩子吗？", py: "nǐ yǒu háizi ma?", ru: "У тебя есть дети?" },
        { speaker: "Б", zh: "没有。你呢？", py: "méiyǒu. nǐ ne?", ru: "Нет. А ты?" },
      ],
    },
    builder: [
      { prompt_ru: "«У меня есть папа»", tokens: ["我", "有", "爸爸"], answer: ["我", "有", "爸爸"], g: "g04a1" },
      { prompt_ru: "«У меня двое детей»", tokens: ["我", "有", "两", "个", "孩子"], answer: ["我", "有", "两", "个", "孩子"], g: "g04a1" },
      { prompt_ru: "«А твой папа?»", tokens: ["你", "的", "爸爸", "呢"], answer: ["你", "的", "爸爸", "呢"], g: "g04a2" },
    ],
    self: { q_ru: "У тебя есть семья? Ответь по-китайски", q_zh: "你有家吗", a_zh: "我有家", a_ru: "У меня есть семья" },
    grammarEx: [
      { id: "g04a1", correct: "我有孩子", wrong: ["有孩子我", "我孩子有", "我有有孩子"] },
      { id: "g04a2", correct: "你呢", wrong: ["呢你", "你你呢", "你你呢"] },
    ],
  },

  L04b: {
    situation: "Ты говоришь, сколько тебе лет и сколько у тебя друзей.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你几岁？", py: "nǐ jǐ suì?", ru: "Сколько тебе лет?" },
        { speaker: "Б", zh: "我十岁。你呢？", py: "wǒ shí suì. nǐ ne?", ru: "Мне десять. А тебе?" },
        { speaker: "А", zh: "我七岁。一，二，三，四，五，六，七，八，九，十。", py: "wǒ qī suì. yī, èr, sān, sì, wǔ, liù, qī, bā, jiǔ, shí.", ru: "Мне семь. Один, два, три, четыре, пять, шесть, семь, восемь, девять, десять." },
        { speaker: "Б", zh: "你有几个孩子？", py: "nǐ yǒu jǐ ge háizi?", ru: "Сколько у тебя детей?" },
      ],
      work: [
        { speaker: "А", zh: "你有几个孩子？", py: "nǐ yǒu jǐ ge háizi?", ru: "Сколько у тебя детей?" },
        { speaker: "Б", zh: "我有三个孩子。", py: "wǒ yǒu sān ge háizi.", ru: "У меня трое детей." },
        { speaker: "А", zh: "你几岁？", py: "nǐ jǐ suì?", ru: "Сколько тебе лет?" },
        { speaker: "Б", zh: "我三十岁。", py: "wǒ sānshí suì.", ru: "Мне тридцать." },
      ],
      study: [
        { speaker: "А", zh: "你几岁？", py: "nǐ jǐ suì?", ru: "Сколько тебе лет?" },
        { speaker: "Б", zh: "我八岁。", py: "wǒ bā suì.", ru: "Мне восемь." },
        { speaker: "А", zh: "你有几个朋友？", py: "nǐ yǒu jǐ ge péngyou?", ru: "Сколько у тебя друзей?" },
        { speaker: "Б", zh: "我有五个朋友。", py: "wǒ yǒu wǔ ge péngyou.", ru: "У меня пять друзей." },
      ],
      self: [
        { speaker: "А", zh: "你有几个孩子？", py: "nǐ yǒu jǐ ge háizi?", ru: "Сколько у тебя детей?" },
        { speaker: "Б", zh: "我有一个孩子。", py: "wǒ yǒu yī ge háizi.", ru: "У меня один ребёнок." },
        { speaker: "А", zh: "他几岁？", py: "tā jǐ suì?", ru: "Сколько ему лет?" },
        { speaker: "Б", zh: "他六岁。", py: "tā liù suì.", ru: "Ему шесть." },
      ],
    },
    builder: [
      { prompt_ru: "«Мне десять лет»", tokens: ["我", "十", "岁"], answer: ["我", "十", "岁"], g: "g04b1" },
      { prompt_ru: "«Три ребёнка»", tokens: ["三", "个", "孩子"], answer: ["三", "个", "孩子"], g: "g04b2" },
      { prompt_ru: "«Сколько тебе лет?»", tokens: ["你", "几", "岁"], answer: ["你", "几", "岁"], g: "g04b1" },
    ],
    self: { q_ru: "Скажи, сколько тебе лет", q_zh: "我十岁", a_zh: "我十岁", a_ru: "Мне десять лет" },
    grammarEx: [
      { id: "g04b1", correct: "我十岁", wrong: ["十岁我", "我岁十", "十我岁"] },
      { id: "g04b2", correct: "三个孩子", wrong: ["孩子三个", "三孩子个", "个三孩子"] },
    ],
  },

  L05a: {
    situation: "Ты спрашиваешь, какой сегодня день и число.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "今天是几月几号？", py: "jīntiān shì jǐ yuè jǐ hào?", ru: "Какое сегодня число?" },
        { speaker: "Б", zh: "今天三月五号。一年有十二个月。", py: "jīntiān sān yuè wǔ hào. yī nián yǒu shí'èr ge yuè.", ru: "Сегодня 5 марта. В году 12 месяцев." },
        { speaker: "А", zh: "今天是星期几？", py: "jīntiān shì xīngqī jǐ?", ru: "Какой сегодня день недели?" },
        { speaker: "Б", zh: "今天星期一。", py: "jīntiān xīngqī yī.", ru: "Сегодня понедельник." },
      ],
      work: [
        { speaker: "А", zh: "今天是几号？", py: "jīntiān shì jǐ hào?", ru: "Какое сегодня число?" },
        { speaker: "Б", zh: "今天八号。", py: "jīntiān bā hào.", ru: "Сегодня восьмое." },
        { speaker: "А", zh: "明天星期几？", py: "míngtiān xīngqī jǐ?", ru: "Какой завтра день недели?" },
        { speaker: "Б", zh: "明天星期二。", py: "míngtiān xīngqī èr.", ru: "Завтра вторник." },
      ],
      study: [
        { speaker: "А", zh: "今天是星期几？", py: "jīntiān shì xīngqī jǐ?", ru: "Какой сегодня день недели?" },
        { speaker: "Б", zh: "今天星期一。", py: "jīntiān xīngqī yī.", ru: "Сегодня понедельник." },
        { speaker: "А", zh: "昨天星期几？", py: "zuótiān xīngqī jǐ?", ru: "Какой был вчера день недели?" },
        { speaker: "Б", zh: "昨天星期二。", py: "zuótiān xīngqī èr.", ru: "Вчера был вторник." },
      ],
      self: [
        { speaker: "А", zh: "今天几月几号？", py: "jīntiān jǐ yuè jǐ hào?", ru: "Какое сегодня число?" },
        { speaker: "Б", zh: "今天五月六号。", py: "jīntiān wǔ yuè liù hào.", ru: "Сегодня 6 мая." },
        { speaker: "А", zh: "明天星期几？", py: "míngtiān xīngqī jǐ?", ru: "Какой завтра день?" },
        { speaker: "Б", zh: "明天星期三。", py: "míngtiān xīngqī sān.", ru: "Завтра среда." },
      ],
    },
    builder: [
      { prompt_ru: "«Сегодня понедельник»", tokens: ["今天", "星期", "一"], answer: ["今天", "星期", "一"], g: "g05a1" },
      { prompt_ru: "«Мне двадцать лет»", tokens: ["我", "二", "十", "岁"], answer: ["我", "二", "十", "岁"], g: "g05a2" },
      { prompt_ru: "«Сегодня пятое марта»", tokens: ["今天", "三", "月", "五", "号"], answer: ["今天", "三", "月", "五", "号"], g: "g05a1" },
    ],
    self: { q_ru: "Скажи «сегодня понедельник»", q_zh: "今天星期一", a_zh: "今天星期一", a_ru: "Сегодня понедельник" },
    grammarEx: [
      { id: "g05a1", correct: "今天星期一", wrong: ["星期今天一", "今天一星期", "星期一今天"] },
      { id: "g05a2", correct: "我二十岁", wrong: ["二十岁我", "我岁二十", "二十我岁"] },
    ],
  },

  L05b: {
    situation: "Ты говоришь, что умеешь делать по-китайски.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你会说汉语吗？", py: "nǐ huì shuō Hànyǔ ma?", ru: "Ты умеешь говорить по-китайски?" },
        { speaker: "Б", zh: "我会说汉语。", py: "wǒ huì shuō Hànyǔ.", ru: "Я умею говорить по-китайски." },
        { speaker: "А", zh: "你会写字吗？", py: "nǐ huì xiě zì ma?", ru: "Ты умеешь писать знаки?" },
        { speaker: "Б", zh: "我会写字。", py: "wǒ huì xiě zì.", ru: "Я умею писать знаки." },
      ],
      work: [
        { speaker: "А", zh: "你会写字吗？", py: "nǐ huì xiě zì ma?", ru: "Ты умеешь писать знаки?" },
        { speaker: "Б", zh: "我不会写字。", py: "wǒ bú huì xiě zì.", ru: "Я не умею писать знаки." },
        { speaker: "А", zh: "你会说汉语吗？", py: "nǐ huì shuō Hànyǔ ma?", ru: "Ты говоришь по-китайски?" },
        { speaker: "Б", zh: "我会说。", py: "wǒ huì shuō.", ru: "Я умею говорить." },
      ],
      study: [
        { speaker: "А", zh: "你会写字吗？", py: "nǐ huì xiě zì ma?", ru: "Ты умеешь писать знаки?" },
        { speaker: "Б", zh: "我会写字。", py: "wǒ huì xiě zì.", ru: "Я умею писать знаки." },
        { speaker: "А", zh: "你会说汉语吗？", py: "nǐ huì shuō Hànyǔ ma?", ru: "Ты говоришь по-китайски?" },
        { speaker: "Б", zh: "我会说汉语。", py: "wǒ huì shuō Hànyǔ.", ru: "Я говорю по-китайски." },
      ],
      self: [
        { speaker: "А", zh: "你会说汉语吗？", py: "nǐ huì shuō Hànyǔ ma?", ru: "Ты умеешь говорить по-китайски?" },
        { speaker: "Б", zh: "我会说汉语。", py: "wǒ huì shuō Hànyǔ.", ru: "Я умею говорить по-китайски." },
        { speaker: "А", zh: "你会写字吗？", py: "nǐ huì xiě zì ma?", ru: "Ты умеешь писать знаки?" },
        { speaker: "Б", zh: "我会写字。", py: "wǒ huì xiě zì.", ru: "Я умею писать знаки." },
      ],
    },
    builder: [
      { prompt_ru: "«Я умею говорить по-китайски»", tokens: ["我", "会", "说", "汉语"], answer: ["我", "会", "说", "汉语"], g: "g05b1" },
      { prompt_ru: "«Я не умею писать знаки»", tokens: ["我", "不", "会", "写", "字"], answer: ["我", "不", "会", "写", "字"], g: "g05b1" },
      { prompt_ru: "«Ты умеешь писать?»", tokens: ["你", "会", "写", "吗"], answer: ["你", "会", "写", "吗"], g: "g05b1" },
    ],
    self: { q_ru: "Скажи «я умею говорить по-китайски»", q_zh: "我会说汉语", a_zh: "我会说汉语", a_ru: "Я умею говорить по-китайски" },
    grammarEx: [
      { id: "g05b1", correct: "我会说汉语", wrong: ["会说汉语我", "我会汉语说", "说我会汉语"] },
    ],
  },

  L06a: {
    situation: "Ты обмениваешься номерами телефонов с новым знакомым.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你的电话是多少？", py: "nǐ de diànhuà shì duōshao?", ru: "Какой у тебя номер?" },
        { speaker: "Б", zh: "我的电话是六六六。", py: "wǒ de diànhuà shì liù liù liù.", ru: "Мой номер — шесть-шесть-шесть." },
        { speaker: "А", zh: "你想说什么？", py: "nǐ xiǎng shuō shénme?", ru: "Что ты хочешь сказать?" },
        { speaker: "Б", zh: "我想说谢谢。", py: "wǒ xiǎng shuō xièxie.", ru: "Я хочу сказать спасибо." },
      ],
      work: [
        { speaker: "А", zh: "你的电话是多少？", py: "nǐ de diànhuà shì duōshao?", ru: "Какой у тебя номер?" },
        { speaker: "Б", zh: "我的电话是六六六。", py: "wǒ de diànhuà shì liù liù liù.", ru: "Мой номер — шесть-шесть-шесть." },
        { speaker: "А", zh: "你有电脑吗？", py: "nǐ yǒu diànnǎo ma?", ru: "У тебя есть компьютер?" },
        { speaker: "Б", zh: "我有电脑。", py: "wǒ yǒu diànnǎo.", ru: "У меня есть компьютер." },
      ],
      study: [
        { speaker: "А", zh: "你想写什么？", py: "nǐ xiǎng xiě shénme?", ru: "Что ты хочешь написать?" },
        { speaker: "Б", zh: "我想写字。", py: "wǒ xiǎng xiě zì.", ru: "Я хочу писать знаки." },
        { speaker: "А", zh: "怎么写？", py: "zěnme xiě?", ru: "Как писать?" },
        { speaker: "Б", zh: "谢谢！", py: "xièxie!", ru: "Спасибо!" },
      ],
      self: [
        { speaker: "А", zh: "你有手机吗？", py: "nǐ yǒu shǒujī ma?", ru: "У тебя есть телефон?" },
        { speaker: "Б", zh: "我有手机。", py: "wǒ yǒu shǒujī.", ru: "У меня есть телефон." },
        { speaker: "А", zh: "你的电话是多少？", py: "nǐ de diànhuà shì duōshao?", ru: "Какой у тебя номер?" },
        { speaker: "Б", zh: "我的电话是五五五。", py: "wǒ de diànhuà shì wǔ wǔ wǔ.", ru: "Мой номер — пять-пять-пять." },
      ],
    },
    builder: [
      { prompt_ru: "«Какой у тебя номер?»", tokens: ["你", "的", "电话", "是", "多少"], answer: ["你", "的", "电话", "是", "多少"], g: "g06a2" },
      { prompt_ru: "«Я хочу говорить»", tokens: ["我", "想", "说"], answer: ["我", "想", "说"], g: "g06a1" },
      { prompt_ru: "«Как писать знаки?»", tokens: ["怎么", "写", "字"], answer: ["怎么", "写", "字"], g: "g06a2" },
    ],
    self: { q_ru: "Скажи «я хочу говорить»", q_zh: "我想说", a_zh: "我想说", a_ru: "Я хочу говорить" },
    grammarEx: [
      { id: "g06a1", correct: "我想说汉语", wrong: ["想说汉语我", "我想汉语说", "说汉语想我"] },
      { id: "g06a2", correct: "怎么写字", wrong: ["写字怎么", "怎么字写", "字写怎么"] },
    ],
  },

  L06b: {
    situation: "Ты спрашиваешь друга, знает ли он и чем занят.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你知道吗？", py: "nǐ zhīdào ma?", ru: "Ты знаешь?" },
        { speaker: "Б", zh: "我知道。", py: "wǒ zhīdào.", ru: "Я знаю." },
        { speaker: "А", zh: "你想玩吗？", py: "nǐ xiǎng wán ma?", ru: "Ты хочешь поиграть?" },
        { speaker: "Б", zh: "我想玩。", py: "wǒ xiǎng wán.", ru: "Я хочу поиграть." },
      ],
      work: [
        { speaker: "А", zh: "你知道电影吗？", py: "nǐ zhīdào diànyǐng ma?", ru: "Ты знаешь этот фильм?" },
        { speaker: "Б", zh: "我知道电影。", py: "wǒ zhīdào diànyǐng.", ru: "Я знаю этот фильм." },
        { speaker: "А", zh: "你想玩吗？", py: "nǐ xiǎng wán ma?", ru: "Хочешь поиграть?" },
        { speaker: "Б", zh: "我想玩。", py: "wǒ xiǎng wán.", ru: "Хочу поиграть." },
      ],
      study: [
        { speaker: "А", zh: "你知道吗？", py: "nǐ zhīdào ma?", ru: "Ты знаешь?" },
        { speaker: "Б", zh: "我知道。", py: "wǒ zhīdào.", ru: "Я знаю." },
        { speaker: "А", zh: "你有问题吗？", py: "nǐ yǒu wèntí ma?", ru: "У тебя есть вопрос?" },
        { speaker: "Б", zh: "我有问题。", py: "wǒ yǒu wèntí.", ru: "У меня есть вопрос." },
      ],
      self: [
        { speaker: "А", zh: "你忙吗？", py: "nǐ máng ma?", ru: "Ты занят?" },
        { speaker: "Б", zh: "不忙。", py: "bù máng.", ru: "Не занят." },
        { speaker: "А", zh: "你想玩吗？", py: "nǐ xiǎng wán ma?", ru: "Хочешь поиграть?" },
        { speaker: "Б", zh: "我想玩。", py: "wǒ xiǎng wán.", ru: "Хочу поиграть." },
      ],
    },
    builder: [
      { prompt_ru: "«Я хочу поиграть»", tokens: ["我", "想", "玩"], answer: ["我", "想", "玩"], g: "g06b1" },
      { prompt_ru: "«Я очень занят»", tokens: ["我", "很", "忙"], answer: ["我", "很", "忙"], g: "g06b1" },
      { prompt_ru: "«Ты хочешь поиграть?»", tokens: ["你", "想", "玩", "吗"], answer: ["你", "想", "玩", "吗"], g: "g06b1" },
    ],
    self: { q_ru: "Скажи «я занят» или «я не занят»", q_zh: "我很忙", a_zh: "我很忙", a_ru: "Я очень занят" },
    grammarEx: [
      { id: "g06b1", correct: "我想玩", wrong: ["想玩我", "我玩想", "玩想我"] },
    ],
  },

  L07a: {
    situation: "Ты спрашиваешь, который час.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "现在几点？", py: "xiànzài jǐ diǎn?", ru: "Который час?" },
        { speaker: "Б", zh: "现在七点十分。", py: "xiànzài qī diǎn shí fēn.", ru: "Сейчас 7:10." },
        { speaker: "А", zh: "现在是什么时间？", py: "xiànzài shì shénme shíjiān?", ru: "Сколько сейчас времени?" },
        { speaker: "Б", zh: "是，现在是早上。", py: "shì, xiànzài shì zǎoshang.", ru: "Да, сейчас утро." },
      ],
      work: [
        { speaker: "А", zh: "现在几点？", py: "xiànzài jǐ diǎn?", ru: "Который час?" },
        { speaker: "Б", zh: "现在八点。", py: "xiànzài bā diǎn.", ru: "Сейчас восемь часов." },
        { speaker: "А", zh: "现在是中午吗？", py: "xiànzài shì zhōngwǔ ma?", ru: "Сейчас полдень?" },
        { speaker: "Б", zh: "是，现在是中午。", py: "shì, xiànzài shì zhōngwǔ.", ru: "Да, сейчас полдень." },
      ],
      study: [
        { speaker: "А", zh: "现在几点？", py: "xiànzài jǐ diǎn?", ru: "Который час?" },
        { speaker: "Б", zh: "现在十点。", py: "xiànzài shí diǎn.", ru: "Сейчас десять часов." },
        { speaker: "А", zh: "现在是晚上吗？", py: "xiànzài shì wǎnshang ma?", ru: "Сейчас вечер?" },
        { speaker: "Б", zh: "是，现在是晚上。", py: "shì, xiànzài shì wǎnshang.", ru: "Да, сейчас вечер." },
      ],
      self: [
        { speaker: "А", zh: "现在几点？", py: "xiànzài jǐ diǎn?", ru: "Который час?" },
        { speaker: "Б", zh: "现在九点。", py: "xiànzài jiǔ diǎn.", ru: "Сейчас девять." },
        { speaker: "А", zh: "现在是晚上吗？", py: "xiànzài shì wǎnshang ma?", ru: "Сейчас вечер?" },
        { speaker: "Б", zh: "是，现在是晚上。", py: "shì, xiànzài shì wǎnshang.", ru: "Да, сейчас вечер." },
      ],
    },
    builder: [
      { prompt_ru: "«Сейчас семь часов»", tokens: ["现在", "七", "点"], answer: ["现在", "七", "点"], g: "g07a1" },
      { prompt_ru: "«Сейчас утро»", tokens: ["现在", "是", "早上"], answer: ["现在", "是", "早上"], g: "g07a2" },
      { prompt_ru: "«Сейчас очень хорошо»", tokens: ["现在", "很", "好"], answer: ["现在", "很", "好"], g: "g07a2" },
    ],
    self: { q_ru: "Скажи «сейчас семь часов»", q_zh: "现在七点", a_zh: "现在七点", a_ru: "Сейчас семь часов" },
    grammarEx: [
      { id: "g07a1", correct: "现在七点", wrong: ["七点现在", "现在点七", "七现在点"] },
      { id: "g07a2", correct: "我现在很好", wrong: ["很好现在我", "我现在好很", "现在很好我"] },
    ],
  },

  L07b: {
    situation: "Ты рассказываешь о своей работе и сне.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你工作吗？", py: "nǐ gōngzuò ma?", ru: "Ты работаешь?" },
        { speaker: "Б", zh: "我工作。", py: "wǒ gōngzuò.", ru: "Я работаю." },
        { speaker: "А", zh: "你几点下班？", py: "nǐ jǐ diǎn xiàbān?", ru: "Во сколько заканчиваешь?" },
        { speaker: "Б", zh: "我五点下班。", py: "wǒ wǔ diǎn xiàbān.", ru: "Я заканчиваю в пять." },
      ],
      work: [
        { speaker: "А", zh: "你几点上班？", py: "nǐ jǐ diǎn shàngbān?", ru: "Во сколько на работу?" },
        { speaker: "Б", zh: "我九点上班。", py: "wǒ jiǔ diǎn shàngbān.", ru: "Я на работе в девять." },
        { speaker: "А", zh: "你几点下班？", py: "nǐ jǐ diǎn xiàbān?", ru: "Во сколько заканчиваешь?" },
        { speaker: "Б", zh: "我五点下班。", py: "wǒ wǔ diǎn xiàbān.", ru: "Заканчиваю в пять." },
      ],
      study: [
        { speaker: "А", zh: "你几点上班？", py: "nǐ jǐ diǎn shàngbān?", ru: "Во сколько на работу?" },
        { speaker: "Б", zh: "我八点上班。", py: "wǒ bā diǎn shàngbān.", ru: "Я на работе в восемь." },
        { speaker: "А", zh: "你几点睡觉？", py: "nǐ jǐ diǎn shuìjiào?", ru: "Во сколько ты спишь?" },
        { speaker: "Б", zh: "我十点睡觉。", py: "wǒ shí diǎn shuìjiào.", ru: "Я сплю в десять." },
      ],
      self: [
        { speaker: "А", zh: "你工作吗？", py: "nǐ gōngzuò ma?", ru: "Ты работаешь?" },
        { speaker: "Б", zh: "我工作。", py: "wǒ gōngzuò.", ru: "Я работаю." },
        { speaker: "А", zh: "你几点回家？", py: "nǐ jǐ diǎn huí jiā?", ru: "Во сколько ты домой?" },
        { speaker: "Б", zh: "我六点回家。", py: "wǒ liù diǎn huí jiā.", ru: "Я домой в шесть." },
      ],
    },
    builder: [
      { prompt_ru: "«Я тоже работаю»", tokens: ["我", "也", "工作"], answer: ["我", "也", "工作"], g: "g07b1" },
      { prompt_ru: "«Я заканчиваю в пять»", tokens: ["我", "五", "点", "下班"], answer: ["我", "五", "点", "下班"], g: "g07b2" },
      { prompt_ru: "«Я иду домой в шесть»", tokens: ["我", "六", "点", "回", "家"], answer: ["我", "六", "点", "回", "家"], g: "g07b1" },
    ],
    self: { q_ru: "Скажи «я работаю»", q_zh: "我工作", a_zh: "我工作", a_ru: "Я работаю" },
    grammarEx: [
      { id: "g07b1", correct: "我工作吧", wrong: ["工作吧我", "我工作吧吧", "吧我工作"] },
      { id: "g07b2", correct: "我睡觉呢", wrong: ["睡觉呢我", "我呢睡觉", "我睡觉呢呢"] },
    ],
  },

  L08a: {
    situation: "Ты объясняешь, где ты живёшь и где что находится.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你住在哪里？", py: "nǐ zhù zài nǎlǐ?", ru: "Где ты живёшь?" },
        { speaker: "Б", zh: "我住在这里。", py: "wǒ zhù zài zhèlǐ.", ru: "Я живу здесь." },
        { speaker: "А", zh: "他在哪里？", py: "tā zài nǎlǐ?", ru: "Где он?" },
        { speaker: "Б", zh: "他在那里。", py: "tā zài nàlǐ.", ru: "Он там." },
      ],
      work: [
        { speaker: "А", zh: "你住在哪里？", py: "nǐ zhù zài nǎlǐ?", ru: "Где ты живёшь?" },
        { speaker: "Б", zh: "我住在这里。", py: "wǒ zhù zài zhèlǐ.", ru: "Я живу здесь." },
        { speaker: "А", zh: "他在家吗？", py: "tā zài jiā ma?", ru: "Он дома?" },
        { speaker: "Б", zh: "他在家。", py: "tā zài jiā.", ru: "Он дома." },
      ],
      study: [
        { speaker: "А", zh: "你在哪里？", py: "nǐ zài nǎlǐ?", ru: "Где ты?" },
        { speaker: "Б", zh: "我在这里。", py: "wǒ zài zhèlǐ.", ru: "Я здесь." },
        { speaker: "А", zh: "他在那里吗？", py: "tā zài nàlǐ ma?", ru: "Он там?" },
        { speaker: "Б", zh: "他在那里。", py: "tā zài nàlǐ.", ru: "Он там." },
      ],
      self: [
        { speaker: "А", zh: "你住在哪里？", py: "nǐ zhù zài nǎlǐ?", ru: "Где ты живёшь?" },
        { speaker: "Б", zh: "我住在这里。", py: "wǒ zhù zài zhèlǐ.", ru: "Я живу здесь." },
        { speaker: "А", zh: "你的家在哪里？", py: "nǐ de jiā zài nǎlǐ?", ru: "Где твоя семья?" },
        { speaker: "Б", zh: "我的家在这里。", py: "wǒ de jiā zài zhèlǐ.", ru: "Моя семья здесь." },
      ],
    },
    builder: [
      { prompt_ru: "«Я живу здесь»", tokens: ["我", "住", "在", "这", "里"], answer: ["我", "住", "在", "这", "里"], g: "g08a2" },
      { prompt_ru: "«Где он?»", tokens: ["他", "在", "哪里"], answer: ["他", "在", "哪里"], g: "g08a2" },
      { prompt_ru: "«Он там»", tokens: ["他", "在", "那", "里"], answer: ["他", "在", "那", "里"], g: "g08a1" },
    ],
    self: { q_ru: "Скажи «я живу здесь»", q_zh: "我住在这里", a_zh: "我住在这里", a_ru: "Я живу здесь" },
    grammarEx: [
      { id: "g08a1", correct: "我在家", wrong: ["在家我", "我家在", "在在家"] },
      { id: "g08a2", correct: "我住在这里", wrong: ["住在这里我", "我在这里住", "这里我住在"] },
    ],
  },

  L08b: {
    situation: "Ты спрашиваешь, где больница и можешь ли ты говорить.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你能说汉语吗？", py: "nǐ néng shuō Hànyǔ ma?", ru: "Ты можешь говорить по-китайски?" },
        { speaker: "Б", zh: "我能说汉语。", py: "wǒ néng shuō Hànyǔ.", ru: "Я могу говорить по-китайски." },
        { speaker: "А", zh: "医院在哪里？", py: "yīyuàn zài nǎlǐ?", ru: "Где больница?" },
        { speaker: "Б", zh: "医院在那里。", py: "yīyuàn zài nàlǐ.", ru: "Больница там." },
      ],
      work: [
        { speaker: "А", zh: "你是医生吗？", py: "nǐ shì yīshēng ma?", ru: "Ты врач?" },
        { speaker: "Б", zh: "我是医生。", py: "wǒ shì yīshēng.", ru: "Я врач." },
        { speaker: "А", zh: "你能说汉语吗？", py: "nǐ néng shuō Hànyǔ ma?", ru: "Ты можешь говорить по-китайски?" },
        { speaker: "Б", zh: "我能说。", py: "wǒ néng shuō.", ru: "Я могу говорить." },
      ],
      study: [
        { speaker: "А", zh: "商店在哪里？", py: "shāngdiàn zài nǎlǐ?", ru: "Где магазин?" },
        { speaker: "Б", zh: "商店在那里。", py: "shāngdiàn zài nàlǐ.", ru: "Магазин там." },
        { speaker: "А", zh: "医院在哪里？", py: "yīyuàn zài nǎlǐ?", ru: "Где больница?" },
        { speaker: "Б", zh: "医院在这里。", py: "yīyuàn zài zhèlǐ.", ru: "Больница здесь." },
      ],
      self: [
        { speaker: "А", zh: "你的房间在哪里？", py: "nǐ de fángjiān zài nǎlǐ?", ru: "Где твоя комната?" },
        { speaker: "Б", zh: "我的房间在这里。", py: "wǒ de fángjiān zài zhèlǐ.", ru: "Моя комната здесь." },
        { speaker: "А", zh: "桌子在哪里？", py: "zhuōzi zài nǎlǐ?", ru: "Где стол?" },
        { speaker: "Б", zh: "桌子在那里。椅子在这里。", py: "zhuōzi zài nàlǐ. yǐzi zài zhèlǐ.", ru: "Стол там. Стул здесь." },
      ],
    },
    builder: [
      { prompt_ru: "«Я могу говорить»", tokens: ["我", "能", "说"], answer: ["我", "能", "说"], g: "g08b1" },
      { prompt_ru: "«Где больница?»", tokens: ["医院", "在", "哪里"], answer: ["医院", "在", "哪里"], g: "g08b1" },
      { prompt_ru: "«Ты врач»", tokens: ["你", "是", "医生"], answer: ["你", "是", "医生"], g: "g08b1" },
    ],
    self: { q_ru: "Скажи «я могу говорить»", q_zh: "我能说", a_zh: "我能说", a_ru: "Я могу говорить" },
    grammarEx: [
      { id: "g08b1", correct: "我能说", wrong: ["能说我", "我能说说", "能能说我"] },
    ],
  },

  L09a: {
    situation: "Ты говоришь, в какой школе учишься и кто в ней есть.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你在哪个学校？", py: "nǐ zài nǎ ge xuéxiào?", ru: "В какой школе ты?" },
        { speaker: "Б", zh: "我在大学。", py: "wǒ zài dàxué.", ru: "Я в университете." },
        { speaker: "А", zh: "这是第一个学生吗？", py: "zhè shì dì yī ge xuésheng ma?", ru: "Это первый студент?" },
        { speaker: "Б", zh: "是，这是第一个学生。", py: "shì, zhè shì dì yī ge xuésheng.", ru: "Да, это первый студент." },
      ],
      work: [
        { speaker: "А", zh: "你在哪个学校？", py: "nǐ zài nǎ ge xuéxiào?", ru: "В какой школе ты?" },
        { speaker: "Б", zh: "我在大学。", py: "wǒ zài dàxué.", ru: "Я в университете." },
        { speaker: "А", zh: "这是第一个老师吗？", py: "zhè shì dì yī ge lǎoshī ma?", ru: "Это первый учитель?" },
        { speaker: "Б", zh: "是，这是第一个老师。", py: "shì, zhè shì dì yī ge lǎoshī.", ru: "Да, это первый учитель." },
      ],
      study: [
        { speaker: "А", zh: "你在哪个学校？", py: "nǐ zài nǎ ge xuéxiào?", ru: "В какой школе ты?" },
        { speaker: "Б", zh: "我在大学。", py: "wǒ zài dàxué.", ru: "Я в университете." },
        { speaker: "А", zh: "这是第二个学生吗？", py: "zhè shì dì èr ge xuésheng ma?", ru: "Это второй студент?" },
        { speaker: "Б", zh: "是，第二个。", py: "shì, dì èr ge.", ru: "Да, второй." },
      ],
      self: [
        { speaker: "А", zh: "你在哪个学校？", py: "nǐ zài nǎ ge xuéxiào?", ru: "В какой школе ты?" },
        { speaker: "Б", zh: "我在学校。", py: "wǒ zài xuéxiào.", ru: "Я в школе." },
        { speaker: "А", zh: "这是第三个学生吗？", py: "zhè shì dì sān ge xuésheng ma?", ru: "Это третий студент?" },
        { speaker: "Б", zh: "是，第三个。", py: "shì, dì sān ge.", ru: "Да, третий." },
      ],
    },
    builder: [
      { prompt_ru: "«Я в университете»", tokens: ["我", "在", "大学"], answer: ["我", "在", "大学"], g: "g09a1" },
      { prompt_ru: "«Первый студент»", tokens: ["第", "一", "个", "学生"], answer: ["第", "一", "个", "学生"], g: "g09a2" },
      { prompt_ru: "«В школе есть ученики»", tokens: ["学校", "里", "有", "学生"], answer: ["学校", "里", "有", "学生"], g: "g09a1" },
    ],
    self: { q_ru: "Скажи «я в университете»", q_zh: "我在大学", a_zh: "我在大学", a_ru: "Я в университете" },
    grammarEx: [
      { id: "g09a1", correct: "学校里有学生", wrong: ["学校学生里有", "里有学生学校", "学生学校里有"] },
      { id: "g09a2", correct: "第一个学生", wrong: ["学生第一个", "一第个学生", "个第一学生"] },
    ],
  },

  L09b: {
    situation: "Ты рассказываешь, где и когда учишься.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你明天在哪里学习？", py: "nǐ míngtiān zài nǎlǐ xuéxí?", ru: "Где ты завтра учишься?" },
        { speaker: "Б", zh: "我明天在学校学习。", py: "wǒ míngtiān zài xuéxiào xuéxí.", ru: "Завтра учусь в школе." },
        { speaker: "А", zh: "你听书吗？", py: "nǐ tīng shū ma?", ru: "Ты слушаешь книги?" },
        { speaker: "Б", zh: "我听书。", py: "wǒ tīng shū.", ru: "Я слушаю книги." },
      ],
      work: [
        { speaker: "А", zh: "你明天在哪里学习？", py: "nǐ míngtiān zài nǎlǐ xuéxí?", ru: "Где ты завтра учишься?" },
        { speaker: "Б", zh: "我明天在大学学习。", py: "wǒ míngtiān zài dàxué xuéxí.", ru: "Завтра учусь в университете." },
        { speaker: "А", zh: "你看见他吗？", py: "nǐ kànjiàn tā ma?", ru: "Ты его видишь?" },
        { speaker: "Б", zh: "我看见他。", py: "wǒ kànjiàn tā.", ru: "Я его вижу." },
      ],
      study: [
        { speaker: "А", zh: "你昨天在哪里学习？", py: "nǐ zuótiān zài nǎlǐ xuéxí?", ru: "Где ты вчера учился?" },
        { speaker: "Б", zh: "我昨天在学校学习。", py: "wǒ zuótiān zài xuéxiào xuéxí.", ru: "Вчера учился в школе." },
        { speaker: "А", zh: "今天有课吗？", py: "jīntiān yǒu kè ma?", ru: "Сегодня есть урок?" },
        { speaker: "Б", zh: "我看见书。", py: "wǒ kànjiàn shū.", ru: "Я вижу книгу." },
      ],
      self: [
        { speaker: "А", zh: "你今天在哪里学习？", py: "nǐ jīntiān zài nǎlǐ xuéxí?", ru: "Где ты сегодня учишься?" },
        { speaker: "Б", zh: "我在学校学习。", py: "wǒ zài xuéxiào xuéxí.", ru: "Я учусь в школе." },
        { speaker: "А", zh: "你听书吗？", py: "nǐ tīng shū ma?", ru: "Ты слушаешь книги?" },
        { speaker: "Б", zh: "我听书。", py: "wǒ tīng shū.", ru: "Я слушаю книги." },
      ],
    },
    builder: [
      { prompt_ru: "«Завтра учусь в школе»", tokens: ["我", "明天", "在", "学校", "学习"], answer: ["我", "明天", "在", "学校", "学习"], g: "g09b1" },
      { prompt_ru: "«Я слушаю книги»", tokens: ["我", "听", "书"], answer: ["我", "听", "书"], g: "g09b1" },
      { prompt_ru: "«Я его вижу»", tokens: ["我", "看见", "他"], answer: ["我", "看见", "他"], g: "g09b1" },
    ],
    self: { q_ru: "Скажи «я учусь в школе»", q_zh: "我在学校学习", a_zh: "我在学校学习", a_ru: "Я учусь в школе" },
    grammarEx: [
      { id: "g09b1", correct: "我明天在学校学习", wrong: ["我明天学习在学校", "明天我在学习学校", "我在学校明天学习"] },
    ],
  },

  L10a: {
    situation: "Ты на рынке и спрашиваешь цену яблок.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "这个苹果怎么样？", py: "zhè ge píngguǒ zěnmeyàng?", ru: "Как это яблоко?" },
        { speaker: "Б", zh: "这个苹果便宜。", py: "zhè ge píngguǒ piányi.", ru: "Это яблоко дешёвое." },
        { speaker: "А", zh: "你想买吗？", py: "nǐ xiǎng mǎi ma?", ru: "Хочешь купить?" },
        { speaker: "Б", zh: "我想买。", py: "wǒ xiǎng mǎi.", ru: "Хочу купить." },
      ],
      work: [
        { speaker: "А", zh: "这个苹果怎么样？", py: "zhè ge píngguǒ zěnmeyàng?", ru: "Как это яблоко?" },
        { speaker: "Б", zh: "很贵。", py: "hěn guì.", ru: "Очень дорогое." },
        { speaker: "А", zh: "你有钱吗？", py: "nǐ yǒu qián ma?", ru: "У тебя есть деньги?" },
        { speaker: "Б", zh: "我有钱。", py: "wǒ yǒu qián.", ru: "У меня есть деньги." },
      ],
      study: [
        { speaker: "А", zh: "这个苹果怎么样？", py: "zhè ge píngguǒ zěnmeyàng?", ru: "Как это яблоко?" },
        { speaker: "Б", zh: "便宜。", py: "piányi.", ru: "Дешёвое." },
        { speaker: "А", zh: "你想买吗？", py: "nǐ xiǎng mǎi ma?", ru: "Хочешь купить?" },
        { speaker: "Б", zh: "我想买。", py: "wǒ xiǎng mǎi.", ru: "Хочу купить." },
      ],
      self: [
        { speaker: "А", zh: "你有钱吗？", py: "nǐ yǒu qián ma?", ru: "У тебя есть деньги?" },
        { speaker: "Б", zh: "我有钱。", py: "wǒ yǒu qián.", ru: "У меня есть деньги." },
        { speaker: "А", zh: "这个苹果贵吗？", py: "zhè ge píngguǒ guì ma?", ru: "Это яблоко дорогое?" },
        { speaker: "Б", zh: "不贵，便宜。", py: "bú guì, piányi.", ru: "Недорогое, дешёвое." },
      ],
    },
    builder: [
      { prompt_ru: "«Это яблоко дешёвое»", tokens: ["这", "个", "苹果", "便宜"], answer: ["这", "个", "苹果", "便宜"], g: "g10a1" },
      { prompt_ru: "«Как это яблоко?»", tokens: ["这", "个", "苹果", "怎么样"], answer: ["这", "个", "苹果", "怎么样"], g: "g10a2" },
      { prompt_ru: "«Хочу купить»", tokens: ["我", "想", "买"], answer: ["我", "想", "买"], g: "g10a1" },
    ],
    self: { q_ru: "Скажи «я хочу купить яблоко»", q_zh: "我想买苹果", a_zh: "我想买苹果", a_ru: "Я хочу купить яблоко" },
    grammarEx: [
      { id: "g10a1", correct: "这个苹果便宜", wrong: ["苹果这个便宜", "这个便宜苹果", "便宜苹果这个"] },
      { id: "g10a2", correct: "这个苹果怎么样", wrong: ["怎么样这个苹果", "这个怎么样苹果", "苹果怎么样这个"] },
    ],
  },

  L10b: {
    situation: "Ты выбираешь одежду и описываешь её.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "这件衣服怎么样？", py: "zhè jiàn yīfu zěnmeyàng?", ru: "Как эта одежда?" },
        { speaker: "Б", zh: "很漂亮。", py: "hěn piàoliang.", ru: "Очень красивая." },
        { speaker: "А", zh: "大吗？", py: "dà ma?", ru: "Большая?" },
        { speaker: "Б", zh: "不大，小。", py: "bú dà, xiǎo.", ru: "Небольшая, маленькая." },
      ],
      work: [
        { speaker: "А", zh: "这本书怎么样？", py: "zhè běn shū zěnmeyàng?", ru: "Как эта книга?" },
        { speaker: "Б", zh: "这本书大。", py: "zhè běn shū dà.", ru: "Эта книга большая." },
        { speaker: "А", zh: "漂亮吗？", py: "piàoliang ma?", ru: "Красивая?" },
        { speaker: "Б", zh: "漂亮。", py: "piàoliang.", ru: "Красивая." },
      ],
      study: [
        { speaker: "А", zh: "这件衣服大吗？", py: "zhè jiàn yīfu dà ma?", ru: "Эта одежда большая?" },
        { speaker: "Б", zh: "不大，小。", py: "bú dà, xiǎo.", ru: "Небольшая, маленькая." },
        { speaker: "А", zh: "这本书怎么样？", py: "zhè běn shū zěnmeyàng?", ru: "Как эта книга?" },
        { speaker: "Б", zh: "很漂亮。", py: "hěn piàoliang.", ru: "Очень красивая." },
      ],
      self: [
        { speaker: "А", zh: "这件衣服漂亮吗？", py: "zhè jiàn yīfu piàoliang ma?", ru: "Эта одежда красивая?" },
        { speaker: "Б", zh: "漂亮，大。", py: "piàoliang, dà.", ru: "Красивая, большая." },
        { speaker: "А", zh: "有小吗？", py: "yǒu xiǎo ma?", ru: "Есть маленькая?" },
        { speaker: "Б", zh: "有。", py: "yǒu.", ru: "Есть." },
      ],
    },
    builder: [
      { prompt_ru: "«Эта одежда красивая»", tokens: ["这", "件", "衣服", "漂亮"], answer: ["这", "件", "衣服", "漂亮"], g: "g10b1" },
      { prompt_ru: "«Эта книга большая»", tokens: ["这", "本", "书", "大"], answer: ["这", "本", "书", "大"], g: "g10b1" },
      { prompt_ru: "«Небольшая, маленькая»", tokens: ["不", "大", "小"], answer: ["不", "大", "小"], g: "g10b1" },
    ],
    self: { q_ru: "Скажи «эта одежда красивая»", q_zh: "这件衣服漂亮", a_zh: "这件衣服漂亮", a_ru: "Эта одежда красивая" },
    grammarEx: [
      { id: "g10b1", correct: "这件衣服漂亮", wrong: ["漂亮这件衣服", "这件漂亮衣服", "衣服漂亮这件"] },
    ],
  },

  L11a: {
    situation: "Ты говоришь, что тебе нравится и что ты сейчас делаешь.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你喜欢汉语吗？", py: "nǐ xǐhuan Hànyǔ ma?", ru: "Тебе нравится китайский?" },
        { speaker: "Б", zh: "我喜欢汉语。", py: "wǒ xǐhuan Hànyǔ.", ru: "Мне нравится китайский." },
        { speaker: "А", zh: "你正在学习吗？", py: "nǐ zhèngzài xuéxí ma?", ru: "Ты сейчас учишься?" },
        { speaker: "Б", zh: "我正在学习。", py: "wǒ zhèngzài xuéxí.", ru: "Я сейчас учусь." },
      ],
      work: [
        { speaker: "А", zh: "你喜欢工作吗？", py: "nǐ xǐhuan gōngzuò ma?", ru: "Тебе нравится работа?" },
        { speaker: "Б", zh: "我喜欢工作。", py: "wǒ xǐhuan gōngzuò.", ru: "Мне нравится работа." },
        { speaker: "А", zh: "你正在工作吗？", py: "nǐ zhèngzài gōngzuò ma?", ru: "Ты сейчас работаешь?" },
        { speaker: "Б", zh: "我正在工作。", py: "wǒ zhèngzài gōngzuò.", ru: "Я сейчас работаю." },
      ],
      study: [
        { speaker: "А", zh: "你喜欢学习吗？", py: "nǐ xǐhuan xuéxí ma?", ru: "Тебе нравится учиться?" },
        { speaker: "Б", zh: "我喜欢学习。", py: "wǒ xǐhuan xuéxí.", ru: "Мне нравится учиться." },
        { speaker: "А", zh: "你正在学习吗？", py: "nǐ zhèngzài xuéxí ma?", ru: "Ты сейчас учишься?" },
        { speaker: "Б", zh: "我正在学习。", py: "wǒ zhèngzài xuéxí.", ru: "Я сейчас учусь." },
      ],
      self: [
        { speaker: "А", zh: "你喜欢汉语吗？", py: "nǐ xǐhuan Hànyǔ ma?", ru: "Тебе нравится китайский?" },
        { speaker: "Б", zh: "我喜欢汉语。", py: "wǒ xǐhuan Hànyǔ.", ru: "Мне нравится китайский." },
        { speaker: "А", zh: "你觉得对吗？", py: "nǐ juéde duì ma?", ru: "Ты считаешь, что правильно?" },
        { speaker: "Б", zh: "我觉得对。", py: "wǒ juéde duì.", ru: "Я считаю, что правильно." },
      ],
    },
    builder: [
      { prompt_ru: "«Мне нравится китайский»", tokens: ["我", "喜欢", "汉语"], answer: ["我", "喜欢", "汉语"], g: "g11a1" },
      { prompt_ru: "«Я сейчас учусь»", tokens: ["我", "正在", "学习"], answer: ["我", "正在", "学习"], g: "g11a2" },
      { prompt_ru: "«Ты любишь меня?»", tokens: ["你", "爱", "我", "吗"], answer: ["你", "爱", "我", "吗"], g: "g11a1" },
    ],
    self: { q_ru: "Скажи «мне нравится китайский»", q_zh: "我喜欢汉语", a_zh: "我喜欢汉语", a_ru: "Мне нравится китайский" },
    grammarEx: [
      { id: "g11a1", correct: "我喜欢不喜欢汉语", wrong: ["不我喜欢汉语", "我喜欢汉语不", "喜欢我不喜欢汉语"] },
      { id: "g11a2", correct: "我正在学习", wrong: ["正在学习我", "我学习正在", "正在我学习"] },
    ],
  },

  L11b: {
    situation: "Ты говоришь, что тебе нужно и кого ты хочешь.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你要猫吗？", py: "nǐ yào māo ma?", ru: "Тебе нужна кошка?" },
        { speaker: "Б", zh: "我要猫。", py: "wǒ yào māo.", ru: "Мне нужна кошка." },
        { speaker: "А", zh: "你要狗吗？", py: "nǐ yào gǒu ma?", ru: "Тебе нужна собака?" },
        { speaker: "Б", zh: "不要。", py: "búyào.", ru: "Не надо." },
      ],
      work: [
        { speaker: "А", zh: "你要狗吗？", py: "nǐ yào gǒu ma?", ru: "Тебе нужна собака?" },
        { speaker: "Б", zh: "我要狗。", py: "wǒ yào gǒu.", ru: "Мне нужна собака." },
        { speaker: "А", zh: "多吗？", py: "duō ma?", ru: "Много?" },
        { speaker: "Б", zh: "不多，少。", py: "bù duō, shǎo.", ru: "Немного." },
      ],
      study: [
        { speaker: "А", zh: "你要学习吗？", py: "nǐ yào xuéxí ma?", ru: "Тебе нужно учиться?" },
        { speaker: "Б", zh: "我要学习。", py: "wǒ yào xuéxí.", ru: "Мне нужно учиться." },
        { speaker: "А", zh: "不要睡觉！", py: "búyào shuìjiào!", ru: "Не спи!" },
        { speaker: "Б", zh: "好。", py: "hǎo.", ru: "Хорошо." },
      ],
      self: [
        { speaker: "А", zh: "你要猫吗？", py: "nǐ yào māo ma?", ru: "Тебе нужна кошка?" },
        { speaker: "Б", zh: "我要猫。", py: "wǒ yào māo.", ru: "Мне нужна кошка." },
        { speaker: "А", zh: "你要狗吗？", py: "nǐ yào gǒu ma?", ru: "Тебе нужна собака?" },
        { speaker: "Б", zh: "不要。", py: "búyào.", ru: "Не надо." },
      ],
    },
    builder: [
      { prompt_ru: "«Мне нужна кошка»", tokens: ["我", "要", "猫"], answer: ["我", "要", "猫"], g: "g11b1" },
      { prompt_ru: "«Не надо собаку»", tokens: ["不", "要", "狗"], answer: ["不", "要", "狗"], g: "g11b1" },
      { prompt_ru: "«Тебе что нужно?»", tokens: ["你", "要", "什么"], answer: ["你", "要", "什么"], g: "g11b1" },
    ],
    self: { q_ru: "Скажи «мне нужна кошка»", q_zh: "我要猫", a_zh: "我要猫", a_ru: "Мне нужна кошка" },
    grammarEx: [
      { id: "g11b1", correct: "我要猫", wrong: ["猫要我", "我要猫猫", "要我猫"] },
    ],
  },

  L12a: {
    situation: "Ты говоришь о погоде.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "今天天气怎么样？", py: "jīntiān tiānqì zěnmeyàng?", ru: "Какая сегодня погода?" },
        { speaker: "Б", zh: "今天下雨了。", py: "jīntiān xià yǔ le.", ru: "Сегодня пошёл дождь." },
        { speaker: "А", zh: "冷吗？", py: "lěng ma?", ru: "Холодно?" },
        { speaker: "Б", zh: "冷。", py: "lěng.", ru: "Холодно." },
      ],
      work: [
        { speaker: "А", zh: "今天天气怎么样？", py: "jīntiān tiānqì zěnmeyàng?", ru: "Какая сегодня погода?" },
        { speaker: "Б", zh: "今天下雪了。", py: "jīntiān xià xuě le.", ru: "Сегодня пошёл снег." },
        { speaker: "А", zh: "热吗？", py: "rè ma?", ru: "Жарко?" },
        { speaker: "Б", zh: "不热，冷。", py: "bú rè, lěng.", ru: "Не жарко, холодно." },
      ],
      study: [
        { speaker: "А", zh: "昨天天气怎么样？", py: "zuótiān tiānqì zěnmeyàng?", ru: "Какая вчера была погода?" },
        { speaker: "Б", zh: "昨天下雨了。", py: "zuótiān xià yǔ le.", ru: "Вчера шёл дождь." },
        { speaker: "А", zh: "今天下雨吗？", py: "jīntiān xià yǔ ma?", ru: "Сегодня дождь?" },
        { speaker: "Б", zh: "今天不下雨。", py: "jīntiān bú xià yǔ.", ru: "Сегодня без дождя." },
      ],
      self: [
        { speaker: "А", zh: "今天天气怎么样？", py: "jīntiān tiānqì zěnmeyàng?", ru: "Какая сегодня погода?" },
        { speaker: "Б", zh: "今天下雨了，冷。", py: "jīntiān xià yǔ le, lěng.", ru: "Сегодня дождь, холодно." },
        { speaker: "А", zh: "有雪吗？", py: "yǒu xuě ma?", ru: "Есть снег?" },
        { speaker: "Б", zh: "有雪。", py: "yǒu xuě.", ru: "Есть снег." },
      ],
    },
    builder: [
      { prompt_ru: "«Сегодня пошёл дождь»", tokens: ["今天", "下雨", "了"], answer: ["今天", "下雨", "了"], g: "g12a1" },
      { prompt_ru: "«Какая сегодня погода?»", tokens: ["今天", "天气", "怎么样"], answer: ["今天", "天气", "怎么样"], g: "g12a2" },
      { prompt_ru: "«Сегодня холодно?»", tokens: ["今天", "冷", "吗"], answer: ["今天", "冷", "吗"], g: "g12a2" },
    ],
    self: { q_ru: "Скажи «сегодня пошёл дождь»", q_zh: "今天下雨了", a_zh: "今天下雨了", a_ru: "Сегодня пошёл дождь" },
    grammarEx: [
      { id: "g12a1", correct: "今天下雨了", wrong: ["下雨了今天", "今天了下雨", "下雨今天了"] },
      { id: "g12a2", correct: "下雨了", wrong: ["了下雨", "下雨雨了", "下雨了了"] },
    ],
  },

  L12b: {
    situation: "Ты говоришь о вкусе и о самочувствии.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "这个苹果怎么样？", py: "zhè ge píngguǒ zěnmeyàng?", ru: "Как это яблоко?" },
        { speaker: "Б", zh: "太好吃了！", py: "tài hǎochī le!", ru: "Слишком вкусно!" },
        { speaker: "А", zh: "你病了吗？", py: "nǐ bìng le ma?", ru: "Ты заболел?" },
        { speaker: "Б", zh: "我生病了。", py: "wǒ shēngbìng le.", ru: "Я заболел." },
      ],
      work: [
        { speaker: "А", zh: "你病了吗？", py: "nǐ bìng le ma?", ru: "Ты заболел?" },
        { speaker: "Б", zh: "我生病了。", py: "wǒ shēngbìng le.", ru: "Я заболел." },
        { speaker: "А", zh: "你看病了吗？", py: "nǐ kànbìng le ma?", ru: "Ты сходил к врачу?" },
        { speaker: "Б", zh: "我看病了。", py: "wǒ kànbìng le.", ru: "Я сходил к врачу." },
      ],
      study: [
        { speaker: "А", zh: "这个苹果怎么样？", py: "zhè ge píngguǒ zěnmeyàng?", ru: "Как это яблоко?" },
        { speaker: "Б", zh: "太好吃了！", py: "tài hǎochī le!", ru: "Слишком вкусно!" },
        { speaker: "А", zh: "你生病了吗？", py: "nǐ shēngbìng le ma?", ru: "Ты заболел?" },
        { speaker: "Б", zh: "我生病了。", py: "wǒ shēngbìng le.", ru: "Я заболел." },
      ],
      self: [
        { speaker: "А", zh: "你病了吗？", py: "nǐ bìng le ma?", ru: "Ты заболел?" },
        { speaker: "Б", zh: "我病了。", py: "wǒ bìng le.", ru: "Я заболел." },
        { speaker: "А", zh: "你看病了吗？", py: "nǐ kànbìng le ma?", ru: "Ты сходил к врачу?" },
        { speaker: "Б", zh: "我看病了。", py: "wǒ kànbìng le.", ru: "Я сходил к врачу." },
      ],
    },
    builder: [
      { prompt_ru: "«Слишком вкусно!»", tokens: ["太", "好吃", "了"], answer: ["太", "好吃", "了"], g: "g12b1" },
      { prompt_ru: "«Я заболел»", tokens: ["我", "生病", "了"], answer: ["我", "生病", "了"], g: "g12b1" },
      { prompt_ru: "«Я сходил к врачу»", tokens: ["我", "看病", "了"], answer: ["我", "看病", "了"], g: "g12b1" },
    ],
    self: { q_ru: "Скажи «слишком вкусно»", q_zh: "太好吃了", a_zh: "太好吃了", a_ru: "Слишком вкусно!" },
    grammarEx: [
      { id: "g12b1", correct: "太好吃了", wrong: ["太好吃", "好吃太了", "太了好吃"] },
    ],
  },

  L13a: {
    situation: "Ты в кафе и просишь чай или воду.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "我可以喝水吗？", py: "wǒ kěyǐ hē shuǐ ma?", ru: "Можно мне попить воды?" },
        { speaker: "Б", zh: "可以。", py: "kěyǐ.", ru: "Можно." },
        { speaker: "А", zh: "请给我茶。", py: "qǐng gěi wǒ chá.", ru: "Дайте, пожалуйста, чай." },
        { speaker: "Б", zh: "给你。", py: "gěi nǐ.", ru: "Вот, держи." },
      ],
      work: [
        { speaker: "А", zh: "我可以喝水吗？", py: "wǒ kěyǐ hē shuǐ ma?", ru: "Можно мне воды?" },
        { speaker: "Б", zh: "可以。", py: "kěyǐ.", ru: "Можно." },
        { speaker: "А", zh: "请给我一下茶。", py: "qǐng gěi wǒ yíxià chá.", ru: "Дайте, пожалуйста, чай." },
        { speaker: "Б", zh: "给你。", py: "gěi nǐ.", ru: "Держи." },
      ],
      study: [
        { speaker: "А", zh: "我可以喝茶吗？", py: "wǒ kěyǐ hē chá ma?", ru: "Можно мне чай?" },
        { speaker: "Б", zh: "可以。", py: "kěyǐ.", ru: "Можно." },
        { speaker: "А", zh: "请给我水。", py: "qǐng gěi wǒ shuǐ.", ru: "Дайте, пожалуйста, воду." },
        { speaker: "Б", zh: "给你。", py: "gěi nǐ.", ru: "Держи." },
      ],
      self: [
        { speaker: "А", zh: "我可以喝一下茶吗？", py: "wǒ kěyǐ hē yíxià chá ma?", ru: "Можно мне попробовать чай?" },
        { speaker: "Б", zh: "可以。", py: "kěyǐ.", ru: "Можно." },
        { speaker: "А", zh: "谢谢！", py: "xièxie!", ru: "Спасибо!" },
        { speaker: "Б", zh: "不客气。", py: "bú kèqi.", ru: "Не за что." },
      ],
    },
    builder: [
      { prompt_ru: "«Можно мне воды?»", tokens: ["我", "可以", "喝", "水", "吗"], answer: ["我", "可以", "喝", "水", "吗"], g: "g13a1" },
      { prompt_ru: "«Дайте, пожалуйста, чай»", tokens: ["请", "给", "我", "茶"], answer: ["请", "给", "我", "茶"], g: "g13a2" },
      { prompt_ru: "«Можно попробовать чай»", tokens: ["我", "喝", "一下", "茶"], answer: ["我", "喝", "一下", "茶"], g: "g13a2" },
    ],
    self: { q_ru: "Скажи «можно мне воды»", q_zh: "我可以喝水吗", a_zh: "我可以喝水吗", a_ru: "Можно мне воды?" },
    grammarEx: [
      { id: "g13a1", correct: "我可以喝水", wrong: ["可以喝水我", "我可以水喝", "喝水可以我"] },
      { id: "g13a2", correct: "喝一下茶", wrong: ["一下喝茶喝", "喝茶一下", "喝一下一下茶"] },
    ],
  },

  L13b: {
    situation: "Ты рассказываешь, что ешь и готовишь.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你吃饭了吗？", py: "nǐ chī fàn le ma?", ru: "Ты поел?" },
        { speaker: "Б", zh: "我吃饭了。", py: "wǒ chī fàn le.", ru: "Я поел." },
        { speaker: "А", zh: "你吃菜吗？", py: "nǐ chī cài ma?", ru: "Ты ешь овощи?" },
        { speaker: "Б", zh: "我吃菜。", py: "wǒ chī cài.", ru: "Я ем овощи." },
      ],
      work: [
        { speaker: "А", zh: "你吃饭了吗？", py: "nǐ chī fàn le ma?", ru: "Ты поел?" },
        { speaker: "Б", zh: "我吃饭了。", py: "wǒ chī fàn le.", ru: "Я поел." },
        { speaker: "А", zh: "你做饭吗？", py: "nǐ zuò fàn ma?", ru: "Ты готовишь?" },
        { speaker: "Б", zh: "我做饭。", py: "wǒ zuò fàn.", ru: "Я готовлю." },
      ],
      study: [
        { speaker: "А", zh: "你吃饭了吗？", py: "nǐ chī fàn le ma?", ru: "Ты поел?" },
        { speaker: "Б", zh: "我吃饭了。", py: "wǒ chī fàn le.", ru: "Я поел." },
        { speaker: "А", zh: "你吃菜吗？", py: "nǐ chī cài ma?", ru: "Ты ешь овощи?" },
        { speaker: "Б", zh: "我吃菜。", py: "wǒ chī cài.", ru: "Я ем овощи." },
      ],
      self: [
        { speaker: "А", zh: "你做饭吗？", py: "nǐ zuò fàn ma?", ru: "Ты готовишь?" },
        { speaker: "Б", zh: "我做饭。", py: "wǒ zuò fàn.", ru: "Я готовлю." },
        { speaker: "А", zh: "你吃饭了吗？", py: "nǐ chī fàn le ma?", ru: "Ты поел?" },
        { speaker: "Б", zh: "我吃饭了。", py: "wǒ chī fàn le.", ru: "Я поел." },
      ],
    },
    builder: [
      { prompt_ru: "«Я поел»", tokens: ["我", "吃", "饭", "了"], answer: ["我", "吃", "饭", "了"], g: "g13b1" },
      { prompt_ru: "«Я готовлю»", tokens: ["我", "做", "饭"], answer: ["我", "做", "饭"], g: "g13b1" },
      { prompt_ru: "«Я ем овощи»", tokens: ["我", "吃", "菜"], answer: ["我", "吃", "菜"], g: "g13b1" },
    ],
    self: { q_ru: "Скажи «я поел»", q_zh: "我吃饭了", a_zh: "我吃饭了", a_ru: "Я поел" },
    grammarEx: [
      { id: "g13b1", correct: "我吃饭", wrong: ["吃饭我", "我饭吃", "饭吃我"] },
    ],
  },

  L14a: {
    situation: "Ты говоришь о транспорте и вождении.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你坐车吗？", py: "nǐ zuò chē ma?", ru: "Ты едешь на машине?" },
        { speaker: "Б", zh: "我坐车。", py: "wǒ zuò chē.", ru: "Я еду на машине." },
        { speaker: "А", zh: "你会开车吗？", py: "nǐ huì kāi chē ma?", ru: "Ты умеешь водить машину?" },
        { speaker: "Б", zh: "我会开车。", py: "wǒ huì kāi chē.", ru: "Я умею водить машину." },
      ],
      work: [
        { speaker: "А", zh: "你坐车吗？", py: "nǐ zuò chē ma?", ru: "Ты едешь на машине?" },
        { speaker: "Б", zh: "我坐车。", py: "wǒ zuò chē.", ru: "Я еду на машине." },
        { speaker: "А", zh: "你开车吗？", py: "nǐ kāi chē ma?", ru: "Ты водишь машину?" },
        { speaker: "Б", zh: "我开车。", py: "wǒ kāi chē.", ru: "Я вожу машину." },
      ],
      study: [
        { speaker: "А", zh: "你会开车吗？", py: "nǐ huì kāi chē ma?", ru: "Ты умеешь водить?" },
        { speaker: "Б", zh: "我会开车。", py: "wǒ huì kāi chē.", ru: "Я умею водить." },
        { speaker: "А", zh: "你坐车吗？", py: "nǐ zuò chē ma?", ru: "Ты едешь на машине?" },
        { speaker: "Б", zh: "我坐车。", py: "wǒ zuò chē.", ru: "Я еду на машине." },
      ],
      self: [
        { speaker: "А", zh: "你开车吗？", py: "nǐ kāi chē ma?", ru: "Ты водишь машину?" },
        { speaker: "Б", zh: "我开车。", py: "wǒ kāi chē.", ru: "Я вожу машину." },
        { speaker: "А", zh: "你坐车吗？", py: "nǐ zuò chē ma?", ru: "Ты едешь на машине?" },
        { speaker: "Б", zh: "我坐车。", py: "wǒ zuò chē.", ru: "Я еду на машине." },
      ],
    },
    builder: [
      { prompt_ru: "«Я еду на машине»", tokens: ["我", "坐", "车"], answer: ["我", "坐", "车"], g: "g14a1" },
      { prompt_ru: "«Я ем»", tokens: ["我", "吃", "饭"], answer: ["我", "吃", "饭"], g: "g14a2" },
      { prompt_ru: "«Ты умеешь водить?»", tokens: ["你", "会", "开", "车", "吗"], answer: ["你", "会", "开", "车", "吗"], g: "g14a1" },
    ],
    self: { q_ru: "Скажи «я вожу машину»", q_zh: "我开车", a_zh: "我开车", a_ru: "Я вожу машину" },
    grammarEx: [
      { id: "g14a1", correct: "我看了一个电影", wrong: ["看了一个电影我", "我看了电影一个", "一个我看了电影"] },
      { id: "g14a2", correct: "我吃饭", wrong: ["吃饭我", "我饭吃", "饭吃我"] },
    ],
  },

  L14b: {
    situation: "Ты говоришь, что вы все сделали вместе.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你们都来了吗？", py: "nǐmen dōu lái le ma?", ru: "Вы все пришли?" },
        { speaker: "Б", zh: "我们都来了。", py: "wǒmen dōu lái le.", ru: "Мы все пришли." },
        { speaker: "А", zh: "你到了吗？", py: "nǐ dào le ma?", ru: "Ты прибыл?" },
        { speaker: "Б", zh: "我到了。", py: "wǒ dào le.", ru: "Я прибыл." },
      ],
      work: [
        { speaker: "А", zh: "你们都工作吗？", py: "nǐmen dōu gōngzuò ma?", ru: "Вы все работаете?" },
        { speaker: "Б", zh: "我们都工作。", py: "wǒmen dōu gōngzuò.", ru: "Мы все работаем." },
        { speaker: "А", zh: "你去吗？", py: "nǐ qù ma?", ru: "Ты идёшь?" },
        { speaker: "Б", zh: "我去。", py: "wǒ qù.", ru: "Я иду." },
      ],
      study: [
        { speaker: "А", zh: "你们都学习吗？", py: "nǐmen dōu xuéxí ma?", ru: "Вы все учитесь?" },
        { speaker: "Б", zh: "我们都学习。", py: "wǒmen dōu xuéxí.", ru: "Мы все учимся." },
        { speaker: "А", zh: "你到了吗？", py: "nǐ dào le ma?", ru: "Ты пришёл?" },
        { speaker: "Б", zh: "我到了。", py: "wǒ dào le.", ru: "Я пришёл." },
      ],
      self: [
        { speaker: "А", zh: "你们都来了吗？", py: "nǐmen dōu lái le ma?", ru: "Вы все пришли?" },
        { speaker: "Б", zh: "我们都来了。", py: "wǒmen dōu lái le.", ru: "Мы все пришли." },
        { speaker: "А", zh: "你去哪里？", py: "nǐ qù nǎlǐ?", ru: "Куда ты идёшь?" },
        { speaker: "Б", zh: "我去家。", py: "wǒ qù jiā.", ru: "Я иду домой." },
      ],
    },
    builder: [
      { prompt_ru: "«Мы все пришли»", tokens: ["我们", "都", "来", "了"], answer: ["我们", "都", "来", "了"], g: "g14b1" },
      { prompt_ru: "«Ты прибыл?»", tokens: ["你", "到", "了", "吗"], answer: ["你", "到", "了", "吗"], g: "g14b1" },
      { prompt_ru: "«Я иду домой»", tokens: ["我", "去", "家"], answer: ["我", "去", "家"], g: "g14b1" },
    ],
    self: { q_ru: "Скажи «мы все пришли»", q_zh: "我们都来了", a_zh: "我们都来了", a_ru: "Мы все пришли" },
    grammarEx: [
      { id: "g14b1", correct: "我们都来了", wrong: ["来了我们都", "我们都来都", "都我们来了"] },
    ],
  },

  L15a: {
    situation: "Ты говоришь, что хочешь ещё и соединяешь слова «и».",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你要喝茶吗？", py: "nǐ yào hē chá ma?", ru: "Хочешь чай?" },
        { speaker: "Б", zh: "我要喝茶，还有水。", py: "wǒ yào hē chá, hái yǒu shuǐ.", ru: "Хочу чай и ещё воду." },
        { speaker: "А", zh: "我和你再见！", py: "wǒ hé nǐ zàijiàn!", ru: "Я с тобой прощаюсь!" },
        { speaker: "Б", zh: "再见！", py: "zàijiàn!", ru: "До свидания!" },
      ],
      work: [
        { speaker: "А", zh: "你要工作吗？", py: "nǐ yào gōngzuò ma?", ru: "Ты будешь работать?" },
        { speaker: "Б", zh: "我要工作，还有学习。", py: "wǒ yào gōngzuò, hái yǒu xuéxí.", ru: "Буду работать и ещё учиться." },
        { speaker: "А", zh: "再见！", py: "zàijiàn!", ru: "До свидания!" },
        { speaker: "Б", zh: "再见！", py: "zàijiàn!", ru: "До свидания!" },
      ],
      study: [
        { speaker: "А", zh: "你要学习吗？", py: "nǐ yào xuéxí ma?", ru: "Ты будешь учиться?" },
        { speaker: "Б", zh: "我要学习，还有工作。", py: "wǒ yào xuéxí, hái yǒu gōngzuò.", ru: "Буду учиться и ещё работать." },
        { speaker: "А", zh: "我和你再见！", py: "wǒ hé nǐ zàijiàn!", ru: "Я с тобой прощаюсь!" },
        { speaker: "Б", zh: "再见！", py: "zàijiàn!", ru: "До свидания!" },
      ],
      self: [
        { speaker: "А", zh: "你要喝水吗？", py: "nǐ yào hē shuǐ ma?", ru: "Хочешь воду?" },
        { speaker: "Б", zh: "我要喝水，还有茶。", py: "wǒ yào hē shuǐ, hái yǒu chá.", ru: "Хочу воду и ещё чай." },
        { speaker: "А", zh: "我和你再见！", py: "wǒ hé nǐ zàijiàn!", ru: "Я с тобой прощаюсь!" },
        { speaker: "Б", zh: "再见！", py: "zàijiàn!", ru: "До свидания!" },
      ],
    },
    builder: [
      { prompt_ru: "«Я и ты»", tokens: ["我", "和", "你"], answer: ["我", "和", "你"], g: "g15a1" },
      { prompt_ru: "«У меня ещё есть вода»", tokens: ["我", "还", "有", "水"], answer: ["我", "还", "有", "水"], g: "g15a1" },
      { prompt_ru: "«У тебя ещё есть чай»", tokens: ["你", "还", "有", "茶"], answer: ["你", "还", "有", "茶"], g: "g15a1" },
    ],
    self: { q_ru: "Скажи «я и ты»", q_zh: "我和你", a_zh: "我和你", a_ru: "Я и ты" },
    grammarEx: [
      { id: "g15a1", correct: "我和你", wrong: ["和我和你", "我你和", "你我他和"] },
    ],
  },

  L15b: {
    situation: "Ты говоришь, что ты и другие делают одно и то же.",
    dialogue: {
      travel: [
        { speaker: "А", zh: "你坐车吗？", py: "nǐ zuò chē ma?", ru: "Ты на машине?" },
        { speaker: "Б", zh: "是，我也坐车。", py: "shì, wǒ yě zuò chē.", ru: "Да, я тоже на машине." },
        { speaker: "А", zh: "你还在这里吗？", py: "nǐ hái zài zhèlǐ ma?", ru: "Ты ещё здесь?" },
        { speaker: "Б", zh: "是，我还在这里。", py: "shì, wǒ hái zài zhèlǐ.", ru: "Да, ещё здесь." },
      ],
      work: [
        { speaker: "А", zh: "你们都工作吗？", py: "nǐmen dōu gōngzuò ma?", ru: "Вы все работаете?" },
        { speaker: "Б", zh: "是，我工作，我的朋友也工作。", py: "shì, wǒ gōngzuò, wǒ de péngyou yě gōngzuò.", ru: "Да, я работаю, и друг тоже." },
        { speaker: "А", zh: "你们都对吗？", py: "nǐmen dōu duì ma?", ru: "Вы все правы?" },
        { speaker: "Б", zh: "是，我们都对。", py: "shì, wǒmen dōu duì.", ru: "Да, мы все правы." },
      ],
      study: [
        { speaker: "А", zh: "你和你的朋友学习吗？", py: "nǐ hé nǐ de péngyou xuéxí ma?", ru: "Ты и твой друг учитесь?" },
        { speaker: "Б", zh: "是，我和我的朋友学习。", py: "shì, wǒ hé wǒ de péngyou xuéxí.", ru: "Да, я и друг учимся." },
        { speaker: "А", zh: "他也在学校吗？", py: "tā yě zài xuéxiào ma?", ru: "Он тоже в школе?" },
        { speaker: "Б", zh: "是，我和他都在学校。", py: "shì, wǒ hé tā dōu zài xuéxiào.", ru: "Да, мы оба в школе." },
      ],
      self: [
        { speaker: "А", zh: "你坐车吗？", py: "nǐ zuò chē ma?", ru: "Ты на машине?" },
        { speaker: "Б", zh: "是，我坐车，我的孩子也坐车。", py: "shì, wǒ zuò chē, wǒ de háizi yě zuò chē.", ru: "Да, я на машине, и ребёнок тоже." },
        { speaker: "А", zh: "你看见他们吗？", py: "nǐ kànjiàn tāmen ma?", ru: "Ты их видишь?" },
        { speaker: "Б", zh: "我看见他们。", py: "wǒ kànjiàn tāmen.", ru: "Я их вижу." },
      ],
    },
    builder: [
      { prompt_ru: "«Я на машине, ты тоже»", tokens: ["我", "坐", "车", "你", "也", "坐"], answer: ["我", "坐", "车", "你", "也", "坐"], g: "g15b1" },
      { prompt_ru: "«Я прав, она тоже права»", tokens: ["我", "对", "她", "也", "对"], answer: ["我", "对", "她", "也", "对"], g: "g15b1" },
      { prompt_ru: "«Я тоже на машине»", tokens: ["我", "也", "坐", "车"], answer: ["我", "也", "坐", "车"], g: "g15b1" },
    ],
    self: { q_ru: "Скажи «я на машине, и ты тоже»", q_zh: "我坐车，你也坐车", a_zh: "我坐车，你也坐车", a_ru: "Я на машине, и ты тоже" },
    grammarEx: [
      { id: "g15b1", correct: "我坐车，你也坐车", wrong: ["我坐车你也，坐车", "车我坐，你也坐", "我坐车，也你坐车"] },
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

// Платсмент: 8 детерминированных слов из L01–L04 (6+ → база есть, старт с темы 4)
export const PLACEMENT_WORDS: string[] = ["你好", "谢谢", "我们", "老师", "学生", "中国", "有", "爸爸"];

// Тона: пиньинь-силабы для аудиотренажёра (тоны 1–4)
export const TONE_PY: string[] = ["mā", "má", "mǎ", "mà"];
// Иероглифы для TTS (все читаются как «ма» в тонах 1–4) — пиньинь TTS озвучивает некорректно
export const TONE_ZH: string[] = ["妈", "麻", "马", "骂"];
