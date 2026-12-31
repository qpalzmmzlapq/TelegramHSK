// scripts/tts.ts — предзапись аудио (npm run tts) → assets/audio/<key>.mp3 + manifest.json.
// Темп для новичков: atempo 0.85×, тишина 200 мс в начале/конце, 2 различимых голоса (A=google, Б=youdao).
// Целый диалог — непрерывный трек (паузы 400 мс между репликами), ключ keyOfDialogue(lesson, goal).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MICRO } from "../src/data/bot/curriculum.js";
import { CONTENT, GOALS } from "../src/data/bot/lessons_content.js";
import { lessonV4 } from "../src/content.js";
import { AUDIO_DIR, keyOf, keyOfVoice, keyOfDialogue, type Voice } from "../src/audio.js";

const G = (t: string): string =>
  `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=${encodeURIComponent(t)}`;
const YD = (t: string): string =>
  `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(t)}&le=zh`;
const BD = (t: string): string =>
  `https://tts.baidu.com/text2audio?tex=${encodeURIComponent(t)}&lan=zh&cuid=baidu_speech_demo&ctp=1&pdt=301&vol=9&per=0&spd=5`;
const SE = (t: string): string =>
  `https://api.streamelements.com/kappa/v2/speech?voice=Zhiyu&text=${encodeURIComponent(t)}`;

const CHAINS: Record<Voice, (t: string) => string[]> = {
  A: (t) => [G(t), YD(t), BD(t), SE(t)],
  B: (t) => [YD(t), G(t), BD(t), SE(t)],
};

const sha1 = (b: Buffer | string) => createHash("sha1").update(b).digest("hex");

async function tryProvider(url: string): Promise<Buffer | null> {
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 10_000);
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

async function fetchRaw(t: string, voice: Voice): Promise<Buffer | null> {
  for (const url of CHAINS[voice](t)) {
    const b = await tryProvider(url);
    if (b) return b;
  }
  return null;
}

function ffmpeg(args: string[]): void {
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
}
function ffprobeMs(file: string): number {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  const sec = parseFloat(out.trim());
  return Number.isFinite(sec) ? Math.round(sec * 1000) : 0;
}

/** Обработка: темп 0.85×, паузы 200 мс в начале и конце, mono. */
function processClip(rawPath: string, outPath: string): void {
  ffmpeg(["-i", rawPath, "-af", "atempo=0.85,adelay=200|200,apad=pad_dur=0.2",
    "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "48k", outPath]);
}

/** Непрерывный трек диалога из уже обработанных реплик (пауза между репликами = 400 мс). */
function concatClips(paths: string[], outPath: string): void {
  if (paths.length === 0) return;
  if (paths.length === 1) {
    ffmpeg(["-i", paths[0], "-c:a", "libmp3lame", "-b:a", "48k", outPath]);
    return;
  }
  const inputs: string[] = [];
  const graphParts: string[] = [];
  const labels: string[] = [];
  paths.forEach((p, i) => {
    inputs.push("-i", p);
    graphParts.push(`[${i}:a]aformat=sample_rates=24000:channel_layouts=mono[a${i}]`);
    labels.push(`[a${i}]`);
  });
  const graph = `${graphParts.join(";")};${labels.join("")}concat=n=${paths.length}:v=0:a=1[out]`;
  ffmpeg([...inputs, "-filter_complex", graph, "-map", "[out]", "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "48k", outPath]);
}

interface ManifestEntry {
  key: string; sha1: string; text: string; voice: Voice | "mix"; duration_ms: number;
  kind: "title" | "word" | "line" | "dialogue" | "tone";
  lesson?: string; goal?: string;
}
const manifest: Record<string, ManifestEntry> = {};
const rawCache = new Map<string, Buffer>();

async function rawFor(text: string, voice: Voice): Promise<Buffer | null> {
  const ck = voice + "\u0000" + text;
  const hit = rawCache.get(ck);
  if (hit) return hit;
  const b = await fetchRaw(text, voice);
  if (b) rawCache.set(ck, b);
  return b;
}

interface Job {
  key: string; text: string; voice: Voice | "mix"; kind: ManifestEntry["kind"];
  lesson?: string; goal?: string; lines?: { text: string; voice: Voice }[];
}
function expectedJobs(): Job[] {
  const jobs: Job[] = [];
  const seen = new Set<string>();
  const push = (j: Job) => {
    if (seen.has(j.key)) return;
    seen.add(j.key);
    jobs.push(j);
  };
  for (const m of MICRO) {
    push({ key: keyOf(m.title_zh), text: m.title_zh, voice: "A", kind: "title", lesson: m.id });
    for (const [zh] of m.words) push({ key: keyOf(zh), text: zh, voice: "A", kind: "word", lesson: m.id });
    const v = lessonV4(m.id);
    for (const goal of GOALS) {
      const gc = v.goals[goal];
      const lines = gc.dialogue.map((l) => ({ text: l.zh, voice: (l.speaker === "Б" ? "B" : "A") as Voice }));
      for (const l of lines) {
        const key = l.voice === "B" ? keyOfVoice(l.text, "B") : keyOf(l.text);
        push({ key, text: l.text, voice: l.voice, kind: "line", lesson: m.id, goal });
      }
      push({ key: keyOfDialogue(m.id, goal), text: lines.map((l) => l.text).join(" / "), voice: "mix", kind: "dialogue", lesson: m.id, goal, lines });
    }
  }
  return jobs;
}

async function main(): Promise<void> {
  mkdirSync(AUDIO_DIR, { recursive: true });
  const jobs = expectedJobs();
  const TONES = ["妈", "麻", "马", "骂"];
  const allJobs = [
    ...jobs,
    ...TONES.map((t): Job => ({ key: keyOf(t), text: t, voice: "A", kind: "tone" })),
  ];
  let prevManifest: Record<string, ManifestEntry> = {};
  const manPath = join(AUDIO_DIR, "manifest.json");
  if (existsSync(manPath)) {
    try { prevManifest = JSON.parse(readFileSync(manPath, "utf8")).files ?? {}; } catch { prevManifest = {}; }
  }
  const tmp = join(tmpdir(), "hsk-tts-" + process.pid);
  mkdirSync(tmp, { recursive: true });
  let ok = 0, fail = 0, skipped = 0, consecFail = 0;

  const lineJobs = allJobs.filter((j) => j.kind !== "dialogue");
  const dlgJobs = allJobs.filter((j) => j.kind === "dialogue");

  const processOne = async (j: Job): Promise<void> => {
    const outPath = join(AUDIO_DIR, j.key + ".mp3");
    const prev = prevManifest[j.key];
    if (prev && prev.text === j.text && prev.voice === j.voice && existsSync(outPath) && statSync(outPath).size > 512) {
      manifest[j.key] = { ...prev, lesson: j.lesson, goal: j.goal, kind: j.kind };
      skipped++;
      return;
    }
    const raw = await rawFor(j.text, j.voice === "mix" ? "A" : j.voice);
    if (!raw) {
      fail++; consecFail++;
      console.error(`  FAIL(${j.voice}): "${j.text}"`);
      return;
    }
    consecFail = 0;
    const rawPath = join(tmp, j.key + ".raw");
    writeFileSync(rawPath, raw);
    processClip(rawPath, outPath);
    const dur = ffprobeMs(outPath);
    if (!existsSync(outPath) || statSync(outPath).size <= 512 || dur <= 0) {
      fail++;
      console.error(`  BAD OUTPUT: "${j.text}"`);
      return;
    }
    const outBuf = readFileSync(outPath);
    manifest[j.key] = { key: j.key, sha1: sha1(outBuf), text: j.text, voice: j.voice, duration_ms: dur, kind: j.kind, lesson: j.lesson, goal: j.goal };
    ok++;
  };

  // фаза 1: реплики/слова/заголовки/тоны — 4 воркера
  let cursor = 0;
  const worker = async () => {
    while (cursor < lineJobs.length) {
      const j = lineJobs[cursor++];
      try { await processOne(j); } catch (e) { fail++; console.error(`  ERR "${j.text}": ${(e as Error).message}`); }
      if ((ok + fail + skipped) % 50 === 0) console.log(`progress: ${ok + fail + skipped}/${allJobs.length} ok=${ok} skip=${skipped} fail=${fail}`);
      if (consecFail >= 25) break;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);

  // фаза 2: целые диалоги (из обработанных реплик)
  for (const j of dlgJobs) {
    if (consecFail >= 25) break;
    const outPath = join(AUDIO_DIR, j.key + ".mp3");
    const prev = prevManifest[j.key];
    if (prev && prev.text === j.text && existsSync(outPath) && statSync(outPath).size > 512) {
      manifest[j.key] = { ...prev, lesson: j.lesson, goal: j.goal, kind: j.kind };
      skipped++;
      continue;
    }
    try {
      const paths = (j.lines ?? []).map((l) => join(AUDIO_DIR, (l.voice === "B" ? keyOfVoice(l.text, "B") : keyOf(l.text)) + ".mp3"));
      if (paths.some((p) => !existsSync(p))) { fail++; console.error(`  DLG MISSING LINES: ${j.lesson}/${j.goal}`); continue; }
      concatClips(paths, outPath);
      const dur = ffprobeMs(outPath);
      const outBuf = readFileSync(outPath);
      manifest[j.key] = { key: j.key, sha1: sha1(outBuf), text: j.text, voice: "mix", duration_ms: dur, kind: j.kind, lesson: j.lesson, goal: j.goal };
      ok++;
    } catch (e) {
      fail++;
      console.error(`  DLG ERR ${j.lesson}/${j.goal}: ${(e as Error).message}`);
    }
  }

  // сироты
  const expected = new Set(allJobs.map((j) => j.key));
  let orphans = 0;
  for (const f of readdirSync(AUDIO_DIR)) {
    if (!f.endsWith(".mp3")) continue;
    if (!expected.has(f.slice(0, -4))) {
      rmSync(join(AUDIO_DIR, f), { force: true });
      orphans++;
    }
  }
  writeFileSync(manPath, JSON.stringify({ version: 2, generated_at: new Date().toISOString(), files: manifest }, null, 1));
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  if (fail > 0) {
    console.error(`TTS INCOMPLETE: total=${allJobs.length} ok=${ok} skip=${skipped} fail=${fail} orphans_removed=${orphans} (перезапусти npm run tts)`);
    process.exit(1);
  }
  console.log(`TTS DONE: total=${allJobs.length} ok=${ok} skip=${skipped} fail=${fail} orphans_removed=${orphans} dir=${AUDIO_DIR}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
