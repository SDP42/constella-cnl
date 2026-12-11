"""Generate the pitch voice-over: one MP3 per narration line plus word timings for captions and cues.

Voice: Microsoft neural voice en-IN-NeerjaExpressiveNeural (Indian English) through the `edge-tts` package.
Only the narration text in frontend/src/app/pitch/narration.json is sent to the speech service.

    python -m pip install --user edge-tts
    python tools/pitch/voice.py            # only lines whose text changed
    python tools/pitch/voice.py --all      # everything

Writes frontend/public/pitch/vo/<id>.mp3 and frontend/src/app/pitch/timings.json:
    { id: { "dur": seconds, "tokens": [ { "w": "TechNova", "t": 0.10 }, ... ], "hash": "..." } }
Each token is a word of the script text exactly as written (punctuation kept, for captions), with the time the voice
starts saying it. The alignment maps the speech service's word boundaries back onto the script text.
"""

from __future__ import annotations

import asyncio
import difflib
import hashlib
import json
import re
import sys
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "frontend" / "src" / "app" / "pitch" / "narration.json"
OUT_AUDIO = ROOT / "frontend" / "public" / "pitch" / "vo"
OUT_TIMINGS = ROOT / "frontend" / "src" / "app" / "pitch" / "timings.json"
VOICE = "en-IN-NeerjaExpressiveNeural"
RATE = "-4%"
BITRATE = 48_000  # edge-tts default output: audio-24khz-48kbitrate-mono-mp3


def norm(s: str) -> str:
    return re.sub(r"[^0-9a-z]", "", s.lower())


def align(text: str, words: list[tuple[float, str]]) -> list[dict]:
    """Give every script token the start time of the spoken word that covers its first character."""
    toks = text.split()
    src_chars: list[int] = []  # char -> token index
    for i, t in enumerate(toks):
        src_chars += [i] * len(norm(t))
    spk = "".join(norm(w) for _, w in words)
    spk_time: list[float] = []
    for t, w in words:
        spk_time += [t] * len(norm(w))
    src = "".join(norm(t) for t in toks)
    times: list[float | None] = [None] * len(toks)
    sm = difflib.SequenceMatcher(a=src, b=spk, autojunk=False)
    for a, b, n in sm.get_matching_blocks():
        for k in range(n):
            ti = src_chars[a + k]
            if times[ti] is None:
                times[ti] = spk_time[b + k]
    # tokens with no letters (e.g. "–") or unmatched: inherit the previous time
    last = 0.0
    out = []
    for t, x in zip(toks, times, strict=True):
        last = x if x is not None else last
        out.append({"w": t, "t": round(last, 3), "ok": x is not None or not norm(t)})
    return out


async def speak(key: str, text: str) -> dict:
    c = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
    audio = bytearray()
    words: list[tuple[float, str]] = []
    async for ch in c.stream():
        if ch["type"] == "audio":
            audio += ch["data"]
        elif ch["type"] == "WordBoundary":
            words.append((ch["offset"] / 1e7, ch["text"]))
    (OUT_AUDIO / f"{key}.mp3").write_bytes(audio)
    tokens = align(text, words)
    unmatched = [t["w"] for t in tokens if not t.pop("ok")]
    dur = round(len(audio) * 8 / BITRATE, 3)
    print(f"  {key:6s} {dur:6.2f}s  {len(words)} spoken words  {len(tokens)} tokens{'  UNMATCHED ' + str(unmatched) if unmatched else ''}")
    return {"dur": dur, "tokens": tokens}


async def main() -> None:
    lines: dict[str, str] = json.loads(SRC.read_text(encoding="utf-8"))
    OUT_AUDIO.mkdir(parents=True, exist_ok=True)
    old = json.loads(OUT_TIMINGS.read_text(encoding="utf-8")) if OUT_TIMINGS.exists() else {}
    every = "--all" in sys.argv
    out = {}
    for key, text in lines.items():
        h = hashlib.sha1(f"{VOICE}|{RATE}|{text}".encode()).hexdigest()[:12]
        if not every and old.get(key, {}).get("hash") == h and (OUT_AUDIO / f"{key}.mp3").exists():
            out[key] = old[key]
            continue
        for attempt in range(4):
            try:
                out[key] = {**await speak(key, text), "hash": h}
                break
            except Exception as e:  # noqa: BLE001 - network hiccups: retry
                print(f"  {key}: retry {attempt + 1} ({e})")
                await asyncio.sleep(2 + attempt * 2)
        else:
            raise SystemExit(f"could not synthesise {key}")
    OUT_TIMINGS.write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding="utf-8")
    total = sum(v["dur"] for v in out.values())
    print(f"{len(out)} lines, {total / 60:.1f} min of narration -> {OUT_TIMINGS.relative_to(ROOT)}")


if __name__ == "__main__":
    asyncio.run(main())
