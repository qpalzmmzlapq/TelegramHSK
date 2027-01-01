// src/data/bot/cast.ts — неизменяемые карточки каста (flow v8, Блок 2).
// 5 рекуррентных персонажей. Каждый диалог = событие между ними:
// setup → twist/информационный разрыв → resolution. Факты накапливаются по
// курсу и ссылаются на прошлые события (сквозная интрига: перепутанные
// личности 李明/安娜 с L01b). Имена и города уже в PROPER (токенизатор i+1 +
// TTS принимают их с первого урока).
export interface CastCard {
  /** Ключ — используется в контенте (partner/cast) и в SELF. */
  key: string;
  name: string; // hanzi
  pinyin: string;
  ru: string;
  gender: "m" | "f";
  nationality: string; // RU
  age: number;
  occupation: string; // RU
  relations: string[]; // RU, связи с другими членами каста
  facts: string[]; // 2–3 факта (RU)
}

export const CAST: readonly CastCard[] = [
  {
    key: "chen",
    name: "陈天中",
    pinyin: "Chén Tiānzhōng",
    ru: "Чэнь Тяньчжун",
    gender: "m",
    nationality: "Китай",
    age: 38,
    occupation: "преподаватель китайского в университете",
    relations: ["учитель 李明", "учитель 白嘉悦"],
    facts: [
      "Живёт в Пекине, преподаёт китайский в университете.",
      "Любит бадминтон — играет после уроков.",
      "Строгий, но добрый: хвалит учеников за старание.",
    ],
  },
  {
    key: "bai",
    name: "白嘉悦",
    pinyin: "Bái Jiāyuè",
    ru: "Бай Цзяюэ",
    gender: "f",
    nationality: "Франция",
    age: 21,
    occupation: "первокурсница, учит китайский",
    relations: ["подруга 安娜", "студентка 陈天中", "одногруппница 李明"],
    facts: [
      "Приезжает из Франции, живёт в Пекине.",
      "В начале курса почти не говорит по-китайски — к концу общается самостоятельно.",
      "Первокурсница, учит китайский.",
    ],
  },
  {
    key: "anna",
    name: "安娜",
    pinyin: "Ānnà",
    ru: "Анна",
    gender: "f",
    nationality: "Россия",
    age: 22,
    occupation: "первокурсница",
    relations: ["подруга 白嘉悦"],
    facts: [
      "Приезжает из России, живёт в Пекине.",
      "Первокурсница, подруга 白嘉悦.",
      "Любит фотографировать друзей.",
    ],
  },
  {
    key: "wang",
    name: "王芳",
    pinyin: "Wáng Fāng",
    ru: "Ван Фан",
    gender: "f",
    nationality: "Китай",
    age: 35,
    occupation: "официантка в ресторане у университета",
    relations: ["знает студентов университета"],
    facts: [
      "Работает официанткой в ресторане рядом с университетом.",
      "Готовит вкусную еду, особенно любит 米饭 и 面.",
      "Добрая: всегда помогает студентам.",
    ],
  },
  {
    key: "li",
    name: "李明",
    pinyin: "Lǐ Míng",
    ru: "Ли Минь",
    gender: "m",
    nationality: "Китай",
    age: 23,
    occupation: "первокурсник",
    relations: ["одногруппник 白嘉悦", "студент 陈天中"],
    facts: [
      "Китайский студент, первокурсник.",
      "Одногруппник 白嘉悦, студент 陈天中.",
      "Помогает иностранным друзьям учить китайский.",
    ],
  },
];

export const CAST_BY_KEY: Record<string, CastCard> = Object.fromEntries(
  CAST.map((c) => [c.key, c]),
);

/** hanzi-имена каста (для токенизатора i+1 и аудита диалогов). */
export const CAST_NAMES: string[] = CAST.map((c) => c.name);

/** Дуга курса: 白嘉悦 «не говорит по-китайски» → «самостоятельно общается». */
export const COURSE_ARC = {
  protagonist: "bai",
  from: "не говорит по-китайски",
  to: "самостоятельно общается",
  intrigue: "перепутанные личности 李明/安娜 (с L01b)",
} as const;

export function castIsFemale(key: string): boolean {
  return CAST_BY_KEY[key]?.gender === "f";
}
