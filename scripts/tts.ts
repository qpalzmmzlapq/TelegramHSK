// scripts/tts.ts — предзапись аудио (npm run tts) → assets/audio/<sha1>.mp3
// Два голоса для диалога: спикер А — google (женский), спикер Б — youdao (другой женский).
// Слова/listening/тоны — нейтральный голос (google). Ключ аудио учитывает голос (sha1(voice\0text)).
// Идемпотентно: существующие файлы >512 байт пропускаются.
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { MICRO } from "../src/data/bot/curriculum.js";
import { CONTENT, GOALS, TONE_PY } from "../src/data/bot/lessons_content.js";
import { AUDIO_DIR, keyOf, keyOfVoice, type Voice } from "../src/audio.js";

const G = (t: string): string =>
  `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=${encodeURIComponent(t)}`;
const YD = (t: string): string =>
  `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(t)}&le=zh`;
const BD = (t: string): string =>
  `https://tts.baidu.com/text2audio?tex=${encodeURIComponent(t)}&lan=zh&cuid=baidu_speech_demo&ctp=1&pdt=301&vol=9&per=0&spd=5`;
const SE = (t: string): string =>
  `https://api.streamelements.com/kappa/v2/speech?voice=Zhiyu&text=${encodeURIComponent(t)}`;

// Голос А (по умолчанию): google → youdao → baidu → streamelements.
// Голос Б: youdao первым (другой тембр), при сбое — google (урок всё равно со звуком).
const CHAINS: Record<Voice, (t: string) => string[]> = {
  A: (t) => [G(t), YD(t), BD(t), SE(t)],
  B: (t) => [YD(t), G(t), BD(t), SE(t)],
};

async function tryProvider(url: string): Promise<Buffer | null> {
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(to);
    if (!res.ok) return null;
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.toLowerCase().startsWith("audio/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length <= 512) return null;
    return buf;
  } catch {
    return null;
  }
}

async function tts(t: string, voice: Voice): Promise<Buffer | null> {
  for (const url of CHAINS[voice](t)) {
    const b = await tryProvider(url);
    if (b) return b;
  }
  return null;
}

async function main(): Promise<void> {
  // [текст, голос, ключ]
  const jobs: { t: string; voice: Voice; key: string }[] = [];
  const push = (t: string, voice: Voice, key: string) => {
    if (!jobs.some((j) => j.key === key)) jobs.push({ t, voice, key });
  };

  for (const m of MICRO) {
    for (const [zh] of m.words) push(zh, "A", keyOf(zh));
    const c = CONTENT[m.id];
    if (!c) continue;
    for (const g of GOALS) {
      for (const l of c.dialogue[g]) {
        const voice: Voice = l.speaker === "Б" ? "B" : "A";
        const key = voice === "B" ? keyOfVoice(l.zh, "B") : keyOf(l.zh);
        push(l.zh, voice, key);
      }
    }
    for (const li of c.listening) push(li.audio_zh, "A", keyOf(li.audio_zh));
  }
  for (const t of TONE_PY) push(t, "A", keyOf(t));

  mkdirSync(AUDIO_DIR, { recursive: true });
  let ok = 0, skipped = 0, fail = 0, consecFail = 0;
  for (let i = 0; i < jobs.length; i++) {
    const { t, voice, key } = jobs[i];
    const path = `${AUDIO_DIR}/${key}.mp3`;
    if (existsSync(path) && statSync(path).size > 512) { skipped++; continue; }
    const buf = await tts(t, voice);
    if (buf) {
      writeFileSync(path, buf);
      ok++;
      consecFail = 0;
    } else {
      fail++;
      consecFail++;
      console.error(`  FAIL(${voice}): "${t}"`);
      if (consecFail >= 20) {
        console.error("Сеть/провайдеры недоступны (20 неудавшихся подряд) — останавливаюсь.");
        break;
      }
    }
    if ((i + 1) % 50 === 0) console.log(`progress: ${i + 1}/${jobs.length} (ok=${ok} skip=${skipped} fail=${fail})`);
  }
  console.log(`TTS DONE: total=${jobs.length} ok=${ok} skipped=${skipped} fail=${fail} dir=${AUDIO_DIR}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
