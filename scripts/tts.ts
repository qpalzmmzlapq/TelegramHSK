// scripts/tts.ts — предзапись аудио v7 (npm run tts) → assets/audio/<key>.mp3 + manifest.json.
// Основной движок: edge-tts (Microsoft neural, бесплатно, без ключа):
//   A = zh-CN-XiaoxiaoNeural (женский), Б = zh-CN-YunxiNeural (мужской), rate -10% (~0.9×).
// Fallback: youdao → google → baidu; если голос Б ушёл в тот же движок, что и А —
// принудительный pitch-shift через ffmpeg (+6%), чтобы голоса были РАЗЛИЧИМЫ всегда.
// v7: ОДИН канонический диалог на урок (48, без goal) + слова бонус-пакетов (kind "pack").
// Паузы 200 мс по краям клипа; целый диалог — склейка реплик (пауза 400 мс = 200+200).
import { createHash } from "node:crypto";
import { execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pinyin } from "pinyin-pro";
import { MICRO } from "../src/data/bot/curriculum.js";
import { PACK_WORDS } from "../src/data/bot/goal_packs.js";
import { lessonV5 } from "../src/content.js";
import { AUDIO_DIR, keyOf, keyOfVoice, keyOfDialogue, type Voice } from "../src/audio.js";

const EDGE_VOICES: Record<Voice, string> = { A: "zh-CN-XiaoxiaoNeural", B: "zh-CN-YunxiNeural" };
const EDGE_RATE = "-10%";

const G = (t: string): string => `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=zh-CN&q=${encodeURIComponent(t)}`;
const YD = (t: string): string => `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(t)}&le=zh`;
const BD = (t: string): string => `https://tts.baidu.com/text2audio?tex=${encodeURIComponent(t)}&lan=zh&cuid=baidu_speech_demo&ctp=1&pdt=301&vol=9&per=0&spd=5`;
const CHAINS: Record<Voice, { name: string; url: (t: string) => string }[]> = {
  A: [{ name: "google", url: G }, { name: "youdao", url: YD }, { name: "baidu", url: BD }],
  B: [{ name: "youdao", url: YD }, { name: "google", url: G }, { name: "baidu", url: BD }],
};

const sha1 = (b: Buffer | string) => createHash("sha1").update(b).digest("hex");

const execFileAsync = promisify(execFile);
async function ffmpeg(args: string[]): Promise<void> {
  await execFileAsync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]).catch((e) => {
    throw new Error((e as { stderr?: string }).stderr || (e as Error).message);
  });
}
function ffprobeMs(file: string): number {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  const sec = parseFloat(out.trim());
  return Number.isFinite(sec) ? Math.round(sec * 1000) : 0;
}

function edgeSynth(text: string, voice: Voice, outRaw: string): boolean {
  try {
    execFileSync("python3", ["-m", "edge_tts", "--voice", EDGE_VOICES[voice], `--rate=${EDGE_RATE}`, "--text", text, "--write-media", outRaw], {
      timeout: 25_000, stdio: ["ignore", "ignore", "pipe"],
    });
    return existsSync(outRaw) && statSync(outRaw).size > 512;
  } catch {
    return false;
  }
}

async function tryProvider(url: string): Promise<Buffer | null> {
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 10_000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(to);
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!ct.startsWith("audio/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 512 ? buf : null;
  } catch {
    return null;
  }
}

async function processClip(rawPath: string, outPath: string, opts: { fallbackTempo: boolean; pitchUp: boolean }, text: string): Promise<void> {
  const filters: string[] = [
    "silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB",
    "areverse", "silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB", "areverse",
  ];
  if (opts.fallbackTempo) filters.push("atempo=0.9");
  if (opts.pitchUp) filters.push("asetrate=24000*1.06", "atempo=1/1.06", "aresample=24000");
  filters.push("adelay=250|250", "apad=pad_dur=0.25");
  await ffmpeg(["-i", rawPath, "-af", filters.join(","), "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "48k", outPath]);
  const sylls = (pinyin(text, { toneType: "none", type: "array", nonZh: "removed" }) as unknown as string[]).filter((x) => /^[a-zü]+$/i.test(x)).length;
  const minMs = Math.max(800, Math.max(1, sylls) * 300) + 80;
  const dur = ffprobeMs(outPath);
  if (dur < minMs) {
    const extra = (minMs - dur + 150) / 1000;
    const tmpOut = outPath + ".pad.mp3";
    await ffmpeg(["-i", outPath, "-af", `apad=pad_dur=${extra.toFixed(3)}`, "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "48k", tmpOut]);
    renameSync(tmpOut, outPath);
  }
}

async function concatClips(paths: string[], outPath: string): Promise<void> {
  if (paths.length === 0) return;
  if (paths.length === 1) { await ffmpeg(["-i", paths[0], "-c:a", "libmp3lame", "-b:a", "48k", outPath]); return; }
  const inputs: string[] = [];
  const parts: string[] = [];
  const labels: string[] = [];
  paths.forEach((p, i) => {
    inputs.push("-i", p);
    parts.push(`[${i}:a]aformat=sample_rates=24000:channel_layouts=mono[a${i}]`);
    labels.push(`[a${i}]`);
  });
  const graph = `${parts.join(";")};${labels.join("")}concat=n=${paths.length}:v=0:a=1[out]`;
  await ffmpeg([...inputs, "-filter_complex", graph, "-map", "[out]", "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "48k", outPath]);
}

interface ManifestEntry {
  key: string; sha1: string; text: string; voice: Voice | "mix"; engine: string; duration_ms: number;
  kind: "title" | "word" | "line" | "dialogue" | "tone" | "si" | "pack";
  lesson?: string; goal?: string;
}
interface Job {
  key: string; text: string; voice: Voice; kind: ManifestEntry["kind"];
  lesson?: string; goal?: string;
  lines?: { text: string; voice: Voice }[];
}

function expectedJobs(): Job[] {
  const jobs: Job[] = [];
  const seen = new Set<string>();
  const push = (j: Job) => { if (!seen.has(j.key)) { seen.add(j.key); jobs.push(j); } };
  for (const m of MICRO) {
    push({ key: keyOf(m.title_zh), text: m.title_zh, voice: "A", kind: "title", lesson: m.id });
    for (const [zh] of m.words) push({ key: keyOf(zh), text: zh, voice: "A", kind: "word", lesson: m.id });
    const v = lessonV5(m.id);
    push({ key: v.si.audio_ref, text: v.si.stimulus_zh, voice: "A", kind: "si", lesson: m.id });
    const lines = v.text.dialogue.map((l) => ({ text: l.zh, voice: (l.speaker === "Б" ? "B" : "A") as Voice }));
    for (const l of lines) push({ key: keyOfVoice(l.text, l.voice), text: l.text, voice: l.voice, kind: "line", lesson: m.id });
    push({ key: keyOfDialogue(m.id), text: lines.map((l) => l.text).join(" / "), voice: "A", kind: "dialogue", lesson: m.id, lines });
  }
  // Бонус-пакеты (цель × тема): слова по одному голосом А.
  for (const w of PACK_WORDS) push({ key: keyOf(w.zh), text: w.zh, voice: "A", kind: "pack", lesson: `pack-${w.goal}-${w.parent}` });
  return jobs;
}

const manifest: Record<string, ManifestEntry> = {};
const rawCache = new Map<string, Buffer>();
const edgeCache = new Map<string, { path: string; ok: boolean }>();

function edgeBatch(jobs: Job[], tmp: string): void {
  if (jobs.length === 0) return;
  const cacheDir = "/tmp/hsk-edge-cache";
  mkdirSync(cacheDir, { recursive: true });
  const req: { key: string; text: string; voice: string; out: string }[] = [];
  for (const j of jobs) {
    const ck = j.voice + "\0" + j.text;
    const out = join(tmp, sha1(ck) + ".edge.mp3");
    const cached = join(cacheDir, sha1(ck) + ".mp3");
    if (existsSync(cached) && statSync(cached).size > 512) {
      copyFileSync(cached, out);
      edgeCache.set(ck, { path: out, ok: true });
    } else {
      req.push({ key: ck, text: j.text, voice: j.voice, out });
    }
  }
  if (req.length === 0) return;
  const jp = join(tmp, "jobs.json"), rp = join(tmp, "result.json");
  writeFileSync(jp, JSON.stringify(req));
  try {
    execFileSync("python3", ["scripts/edge_batch.py", jp, rp], { timeout: 600_000, stdio: ["ignore", "ignore", "pipe"] });
    const res = JSON.parse(readFileSync(rp, "utf8")) as { ok: Record<string, string>; fail: Record<string, string> };
    for (const [k, path] of Object.entries(res.ok ?? {})) {
      if (existsSync(path) && statSync(path).size > 512) {
        edgeCache.set(k, { path, ok: true });
        try { copyFileSync(path, join(cacheDir, sha1(k) + ".mp3")); } catch { /* ignore */ }
      }
    }
  } catch (e) {
    console.warn("edge batch failed:", (e as Error).message);
  }
}

async function ensureRaw(job: Job, tmp: string): Promise<{ path: string; engine: string; fallback: boolean } | null> {
  const ck = job.voice + "\0" + job.text;
  const cachedE = edgeCache.get(ck);
  if (cachedE?.ok) return { path: cachedE.path, engine: `edge:${EDGE_VOICES[job.voice]}`, fallback: false };
  let buf = rawCache.get(ck);
  let engine = "";
  if (!buf) {
    for (const p of CHAINS[job.voice]) {
      const b = await tryProvider(p.url(job.text));
      if (b) { buf = b; engine = p.name; break; }
    }
    if (buf) rawCache.set(ck, buf);
  } else {
    engine = "cached-fallback";
  }
  if (!buf) return null;
  const rp = join(tmp, sha1(ck) + ".fb.raw");
  writeFileSync(rp, buf);
  return { path: rp, engine, fallback: true };
}

async function main(): Promise<void> {
  mkdirSync(AUDIO_DIR, { recursive: true });
  const jobs = expectedJobs();
  const TONES = ["妈", "麻", "马", "骂"];
  const allJobs: Job[] = [
    ...jobs,
    ...TONES.map((t): Job => ({ key: keyOf(t), text: t, voice: "A", kind: "tone" })),
  ];
  let prevManifest: Record<string, ManifestEntry> = {};
  const manPath = join(AUDIO_DIR, "manifest.json");
  if (existsSync(manPath)) {
    try { prevManifest = JSON.parse(readFileSync(manPath, "utf8")).files ?? {}; } catch { prevManifest = {}; }
  }
  const tmp = join(tmpdir(), "hsk-tts5-" + process.pid);
  mkdirSync(tmp, { recursive: true });
  let ok = 0, fail = 0, skipped = 0;
  const printed = new Set<number>();

  const lineJobs = allJobs.filter((j) => j.kind !== "dialogue");
  const dlgJobs = allJobs.filter((j) => j.kind === "dialogue");

  const isSkip = (j: Job): boolean => {
    const outPath = join(AUDIO_DIR, j.key + ".mp3");
    const prev = prevManifest[j.key];
    const expectedEngine = `edge:${EDGE_VOICES[j.voice]}`;
    return !!(prev && prev.text === j.text && prev.voice === j.voice && prev.engine === expectedEngine && existsSync(outPath) && statSync(outPath).size > 512);
  };
  for (const j of lineJobs) {
    if (isSkip(j)) {
      const prev = prevManifest[j.key];
      manifest[j.key] = { ...prev, lesson: j.lesson, goal: j.goal, kind: j.kind };
      skipped++;
    }
  }
  const needJobs = lineJobs.filter((j) => !manifest[j.key]);
  console.log(`edge batch: need=${needJobs.length} skip=${skipped}`);
  edgeBatch(needJobs, tmp);

  const processOne = async (j: Job): Promise<void> => {
    const outPath = join(AUDIO_DIR, j.key + ".mp3");
    if (manifest[j.key]) return;
    const raw = await ensureRaw(j, tmp);
    if (!raw) { fail++; console.error(`  FAIL(${j.voice}): "${j.text}"`); return; }
    const isFallbackB = raw.fallback && j.voice === "B";
    const engine = isFallbackB ? `${raw.engine}+pitch` : raw.engine;
    await processClip(raw.path, outPath, { fallbackTempo: raw.fallback, pitchUp: isFallbackB }, j.text);
    const dur = ffprobeMs(outPath);
    if (!existsSync(outPath) || statSync(outPath).size <= 512 || dur <= 0) { fail++; console.error(`  BAD OUTPUT: "${j.text}"`); return; }
    const outBuf = readFileSync(outPath);
    manifest[j.key] = { key: j.key, sha1: sha1(outBuf), text: j.text, voice: j.voice, engine, duration_ms: dur, kind: j.kind, lesson: j.lesson, goal: j.goal };
    ok++;
  };

  let cursor = 0;
  const worker = async () => {
    while (cursor < needJobs.length) {
      const j = needJobs[cursor++];
      try { await processOne(j); } catch (e) { fail++; console.error(`  ERR "${j.text}": ${(e as Error).message}`); }
      const totalNow = ok + fail + skipped;
      if (totalNow % 100 === 0 && !printed.has(totalNow)) { printed.add(totalNow); console.log(`progress: ${totalNow}/${allJobs.length} ok=${ok} skip=${skipped} fail=${fail}`); }
    }
  };
  await Promise.all(Array.from({ length: 5 }, () => worker()));

  for (const j of dlgJobs) {
    const outPath = join(AUDIO_DIR, j.key + ".mp3");
    const prev = prevManifest[j.key];
    if (prev && prev.text === j.text && prev.engine === "edge-mix" && existsSync(outPath) && statSync(outPath).size > 512) {
      manifest[j.key] = { ...prev, lesson: j.lesson, goal: j.goal, kind: j.kind };
      skipped++;
      continue;
    }
    try {
      const paths = (j.lines ?? []).map((l) => join(AUDIO_DIR, keyOfVoice(l.text, l.voice) + ".mp3"));
      if (paths.some((p) => !existsSync(p))) { fail++; console.error(`  DLG MISSING LINES: ${j.lesson}/${j.goal}`); continue; }
      await concatClips(paths, outPath);
      const dur = ffprobeMs(outPath);
      const outBuf = readFileSync(outPath);
      manifest[j.key] = { key: j.key, sha1: sha1(outBuf), text: j.text, voice: "mix", engine: "edge-mix", duration_ms: dur, kind: j.kind, lesson: j.lesson, goal: j.goal };
      ok++;
    } catch (e) { fail++; console.error(`  DLG ERR ${j.lesson}/${j.goal}: ${(e as Error).message}`); }
  }

  const expected = new Set(allJobs.map((j) => j.key));
  let orphans = 0;
  for (const f of readdirSync(AUDIO_DIR)) {
    if (!f.endsWith(".mp3")) continue;
    if (!expected.has(f.slice(0, -4))) { rmSync(join(AUDIO_DIR, f), { force: true }); orphans++; }
  }
  writeFileSync(manPath, JSON.stringify({ version: 3, engine: "edge-tts", generated_at: new Date().toISOString(), files: manifest }, null, 1));
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  if (fail > 0) {
    console.error(`TTS INCOMPLETE: total=${allJobs.length} ok=${ok} skip=${skipped} fail=${fail} orphans=${orphans} (перезапусти npm run tts)`);
    process.exit(1);
  }
  console.log(`TTS DONE: total=${allJobs.length} ok=${ok} skip=${skipped} fail=${fail} orphans=${orphans} dir=${AUDIO_DIR}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
