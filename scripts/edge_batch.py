#!/usr/bin/env python3
"""scripts/edge_batch.py — пакетная генерация edge-tts (несколько голосов, конкурентно).
Usage: python3 scripts/edge_batch.py jobs.json result.json
jobs.json: [{"key": "...", "text": "...", "voice": "A|B", "out": "/tmp/..."}]
result.json: {"ok": {"<key>": "<out>"}, "fail": {"<key>": "err"}}
"""
import asyncio
import json
import sys

import edge_tts

VOICES = {"A": "zh-CN-XiaoxiaoNeural", "B": "zh-CN-YunxiNeural"}
RATE = "-10%"


async def one(job, sem, ok, fail):
    key = job["key"]
    out = job["out"]
    voice = VOICES.get(job.get("voice", "A"), VOICES["A"])
    async with sem:
        for attempt in range(2):
            try:
                comm = edge_tts.Communicate(job["text"], voice, rate=RATE)
                await comm.save(out)
                ok[key] = out
                return
            except Exception as e:  # noqa: BLE001
                if attempt == 1:
                    fail[key] = str(e)[:200]
                else:
                    await asyncio.sleep(0.4)


async def main():
    jobs_path, result_path = sys.argv[1], sys.argv[2]
    with open(jobs_path, encoding="utf-8") as f:
        jobs = json.load(f)
    sem = asyncio.Semaphore(int(job_env("EDGE_CONCURRENCY", "8")))
    ok, fail = {}, {}
    await asyncio.gather(*(one(j, sem, ok, fail) for j in jobs))
    with open(result_path, "w", encoding="utf-8") as f:
        json.dump({"ok": ok, "fail": fail}, f, ensure_ascii=False)


def job_env(name, default):
    import os
    return os.environ.get(name, default)


if __name__ == "__main__":
    asyncio.run(main())
