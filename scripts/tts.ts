// scripts/tts.ts — предзапись аудио (npm run tts) → assets/audio/<sha1(text)>.mp3
// Цепочка провайдеров (таймаут 3с, content-type audio/*, размер >512 байт):
// 1) youdao  2) streamelements  3) baidu  4) google translate_tts
// Идемпотентно: существующие файлы >512 байт пропускаются.
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { MICRO } from "../src/data/bot/curriculum.js";
import { CONTENT, GOALS, TONE_PY } from "../src/data/bot/lessons_content.js";
import { AUDIO_DIR, keyOf } from "../src/audio.js";

const PROVIDERS = (t: string): string[] => [
  `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(t)}&le=zh`,
  `https://api.streamelements.com/kappa/v2/speech?voice=Zhiyu&text=${encodeURIComponent(t)}`,
  `https://tts.baidu.com/text2audio?tex=${encodeURIComponent(t)}&lan=zh&cuid=baidu_speech_demo&ctp=1&pdt=301&vol=9&per=0&spd=5`,
  `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=${encodeURIComponent(t)}`,
];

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

async function tts(t: string): Promise<Buffer | null> {
  for (const url of PROVIDERS(t)) {
    const b = await tryProvider(url);
    if (b) return b;
  }
  return null;
}

async function main(): Promise<void> {
  const texts = new Set<string>();
  for (const m of MICRO) {
    for (const [zh] of m.words) texts.add(zh);
    const c = CONTENT[m.id];
    if (!c) continue;
    for (const g of GOALS) for (const l of c.dialogue[g]) texts.add(l.zh);
    for (const li of c.listening) texts.add(li.audio_zh);
  }
  for (const t of TONE_PY) texts.add(t);
  const all = [...texts];

  mkdirSync(AUDIO_DIR, { recursive: true });
  let ok = 0, skipped = 0, fail = 0, consecFail = 0;
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    const path = `${AUDIO_DIR}/${keyOf(t)}.mp3`;
    if (existsSync(path) && statSync(path).size > 512) { skipped++; continue; }
    const buf = await tts(t);
    if (buf) {
      writeFileSync(path, buf);
      ok++;
      consecFail = 0;
    } else {
      fail++;
      consecFail++;
      console.error(`  FAIL: "${t}"`);
      if (consecFail >= 20) {
        console.error("Сеть/провайдеры недоступны (20 неудавшихся подряд) — останавливаюсь.");
        break;
      }
    }
    if ((i + 1) % 50 === 0) console.log(`progress: ${i + 1}/${all.length} (ok=${ok} skip=${skipped} fail=${fail})`);
  }
  console.log(`TTS DONE: total=${all.length} ok=${ok} skipped=${skipped} fail=${fail} dir=${AUDIO_DIR}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
