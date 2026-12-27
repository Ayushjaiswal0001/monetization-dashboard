#!/usr/bin/env python3
"""Render Momo's Big Sneeze Kite from queue/natkhat-toons/momo-sneeze-kite/episode.json.

Steps:
  1. Resolve {STYLE}/{CHAR_n} placeholders in image_prompt, end_frame_prompt and
     motion_prompt -> resolved-manifest.json (no placeholder leaks downstream).
  2. Synthesize narration per clip with edge-tts (en-US-JennyNeural), capturing
     word-level timing for pop captions.
  3. Render each 5s clip: still card image -> 1080x1920 30fps varied camera
     choreography + burned-in pop captions (word-level SRT) + SFX.
  4. Concat clips, mix ducked BGM, loudnorm to -14 LUFS, 48 kHz stereo AAC 192k,
     yuv420p, +faststart -> output mp4.

Usage: python scripts/build_momo_episode.py [--skip-tts] [--episode DIR] [--output NAME]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EP_DIR = ROOT / "queue" / "natkhat-toons" / "momo-sneeze-kite"
VOICE = "en-US-JennyNeural"
VOICE_RATE = "+2%"
VOICE_PITCH = "+2Hz"
FPS = 30
W, H = 1080, 1920
BGM = ROOT / "assets" / "bgm" / "natkhat_toons_kids.mp3"
SFX_DIR = ROOT / "assets" / "sfx"
TAG = re.compile(r"\{(STYLE|CHAR_\d)\}")

# Per-clip camera choreography (zoompan expressions). Varies motion per scene.
CAMERA_MODES = {
    1: "push",      # slow push-in
    2: "panright",  # gentle pan right
    3: "punch",     # punch-in on sneeze beat
    4: "panleft",   # tracking left
    5: "push",      # slow zoom in
    6: "push",      # close-up push
    7: "punch",     # sneeze punch
    8: "panup",     # tilt up follow kite
    9: "drift",     # subtle micro-drift
    10: "push",     # ease back to scene 1
}

# Per-clip SFX cues: (asset, start_sec, gain).
SFX_CUES = {
    1: [("pop", 0.15, 0.25), ("whoosh", 2.6, 0.18)],
    2: [("click", 0.2, 0.22)],
    3: [("boing", 0.35, 0.4), ("whoosh", 0.6, 0.3), ("pop", 2.2, 0.25)],
    4: [("whoosh", 0.3, 0.28), ("riser", 3.4, 0.18)],
    5: [("click", 0.5, 0.22), ("click", 1.1, 0.22)],
    6: [("ding", 0.4, 0.35), ("ding", 1.6, 0.3)],
    7: [("boing", 0.4, 0.35), ("whoosh", 0.7, 0.3), ("pop", 2.6, 0.35)],
    8: [("whoosh", 0.2, 0.4), ("riser", 1.6, 0.25), ("ding", 3.6, 0.3)],
    9: [("pop", 0.6, 0.28), ("boing", 3.0, 0.35), ("ding", 3.7, 0.25)],
    10: [("ding", 0.4, 0.3), ("pop", 2.2, 0.22)],
}


def run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    kw.setdefault("cwd", str(ROOT))
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def resolve_manifest(ep_dir: Path) -> dict:
    ep = json.loads((ep_dir / "episode.json").read_text(encoding="utf-8"))
    tags = {c["id"]: c["lock_tag"] for c in ep["characters"]}
    tags["STYLE"] = ep["style_lock"]

    def fill(text: str) -> str:
        return TAG.sub(lambda m: tags[m.group(1)], text)

    leaks = []
    for clip in ep["clips"]:
        for field in ("image_prompt", "end_frame_prompt", "motion_prompt"):
            clip[field] = fill(clip[field])
            if TAG.search(clip[field]) or re.search(r"\bCHAR_\d\b", clip[field]):
                leaks.append(f"clip {clip['scene_id']} {field}")
    if leaks:
        sys.exit(f"REJECT: placeholders left in {', '.join(leaks)}")

    resolved = {
        "episode": "momo-sneeze-kite",
        "channel": ep["channel"],
        "language": ep["language"],
        "title": ep["title_options"][0],
        "description": ep["description"],
        "hashtags": ep["hashtags"],
        "cover_frame": ep["cover_frame"],
        "style_lock": ep["style_lock"],
        "negative_prompt": ep["negative_prompt"],
        "total_duration_sec": sum(c["duration_sec"] for c in ep["clips"]),
        "word_count": sum(len(c["narration"].split()) for c in ep["clips"]),
        "characters": [
            {**c, "reference_image": f"refs/{'momo_ref' if c['id'] == 'CHAR_1' else 'tiku_ref'}.jpg"}
            for c in ep["characters"]
        ],
        "voice": {"name": VOICE, "rate": VOICE_RATE, "pitch": VOICE_PITCH},
        "clips": [
            {
                **c,
                "image": f"images/clip_{c['scene_id']:02d}.jpg",
                "sfx_cues": [{"asset": f"assets/sfx/{a}.wav", "at": t, "gain": g} for a, t, g in SFX_CUES.get(c["scene_id"], [])],
            }
            for c in ep["clips"]
        ],
    }
    (ep_dir / "resolved-manifest.json").write_text(json.dumps(resolved, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return resolved


def probe_duration(path: Path) -> float:
    out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)]).stdout.strip()
    return float(out)


def trim_silence(src: Path, dst: Path) -> None:
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(src),
        "-af", "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,"
               "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,aresample=48000",
        "-ac", "2", str(dst),
    ])


async def synth_all(clips: list[dict], audio_dir: Path) -> None:
    import edge_tts

    async def one(clip: dict) -> None:
        text = clip["narration"]
        raw = audio_dir / f"vo_{clip['scene_id']:02d}.mp3"
        meta = audio_dir / f"vo_{clip['scene_id']:02d}.json"
        trimmed = audio_dir / f"vo_{clip['scene_id']:02d}_trim.wav"
        for rate_pct in (2, 12, 22, 32, 45):
            comm = edge_tts.Communicate(text, VOICE, rate=f"+{rate_pct}%", pitch=VOICE_PITCH, boundary="WordBoundary")
            await comm.save(str(raw), str(meta))
            if not raw.exists() or raw.stat().st_size < 1000:
                continue
            await asyncio.to_thread(trim_silence, raw, trimmed)
            dur = probe_duration(trimmed)
            if dur <= 4.45:
                return
            print(f"[tts] clip {clip['scene_id']}: {dur:.2f}s at +{rate_pct}%, retrying faster")
        print(f"[warn] VO for clip {clip['scene_id']} still longer than 4.45s")

    await asyncio.gather(*(one(c) for c in clips))


def generate_srt(ep_dir: Path, audio_dir: Path, clips: list[dict]) -> None:
    import edge_tts
    clips_dir = ep_dir / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)
    for c in clips:
        sid = c["scene_id"]
        meta = audio_dir / f"vo_{sid:02d}.json"
        srt_path = clips_dir / f"clip_{sid:02d}.srt"
        if not meta.exists():
            # No timing data; skip captions for this clip.
            srt_path.write_text("", encoding="utf-8")
            continue
        sub = edge_tts.SubMaker()
        for line in meta.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            msg = json.loads(line)
            if msg.get("type") in ("WordBoundary", "SentenceBoundary"):
                sub.feed(msg)
        try:
            srt = sub.get_srt()
        except Exception:
            srt = ""
        srt_path.write_text(srt, encoding="utf-8")


def zoompan_expr(mode: str, frames: int) -> str:
    if mode == "push":
        return f"zoompan=z='min(zoom+0.0009,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS}"
    if mode == "punch":
        return f"zoompan=z='if(lt(on,8),1.0,min(zoom+0.0025,1.18))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS}"
    if mode == "panright":
        return f"zoompan=z='1.06':x='min(iw-iw/zoom,on*2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS}"
    if mode == "panleft":
        return f"zoompan=z='1.06':x='max(0,iw-iw/zoom-on*2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS}"
    if mode == "panup":
        return f"zoompan=z='1.08':x='iw/2-(iw/zoom/2)':y='max(0,ih-ih/zoom-on*1.5)':d={frames}:s={W}x{H}:fps={FPS}"
    if mode == "drift":
        return f"zoompan=z='1.04+0.0003*sin(on/10)':x='iw/2-(iw/zoom/2)+2*sin(on/15)':y='ih/2-(ih/zoom/2)+2*cos(on/15)':d={frames}:s={W}x{H}:fps={FPS}"
    return f"zoompan=z='min(zoom+0.0009,1.10)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s={W}x{H}:fps={FPS}"


def render_clip(clip: dict, ep_dir: Path, audio_dir: Path, clips_dir: Path) -> Path:
    sid = clip["scene_id"]
    dur = clip["duration_sec"]
    frames = dur * FPS
    image = ep_dir / clip["image"]
    vo = audio_dir / f"vo_{sid:02d}_trim.wav"
    out = clips_dir / f"clip_{sid:02d}.mp4"
    cues = clip.get("sfx_cues", [])
    srt = clips_dir / f"clip_{sid:02d}.srt"
    mode = CAMERA_MODES.get(sid, "push")
    zp = zoompan_expr(mode, frames)

    inputs = ["-i", str(image), "-i", str(vo)]
    for cue in cues:
        inputs += ["-i", str(ROOT / cue["asset"])]

    filters = [
        f"[0:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
        f"{zp},"
        f"subtitles={srt.relative_to(ROOT).as_posix()}:force_style='FontName=Arial,PrimaryColour=&H00FFFDF9,OutlineColour=&H001C1B18,BackColour=&H80000000,BorderStyle=1,Outline=3,Shadow=1,FontSize=26,MarginV=420,Alignment=2',"
        f"format=yuv420p[v]",
        "[1:a]aresample=48000,adelay=250|250,apad[vo]",
    ]
    mix_labels = ["[vo]"]
    for i, cue in enumerate(cues, start=2):
        ms = int(cue["at"] * 1000)
        filters.append(f"[{i}:a]aresample=48000,volume={cue['gain']},adelay={ms}|{ms}[s{i}]")
        mix_labels.append(f"[s{i}]")
    filters.append(
        "".join(mix_labels) + f"amix=inputs={len(mix_labels)}:duration=first:dropout_transition=0:normalize=0,"
        f"atrim=0:{dur},aformat=sample_rates=48000:channel_layouts=stereo[a]"
    )

    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        *inputs,
        "-filter_complex", ";".join(filters),
        "-map", "[v]", "-map", "[a]",
        "-t", str(dur), "-r", str(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-threads", "2",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart",
        str(out),
    ]
    run(cmd)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-tts", action="store_true")
    ap.add_argument("--episode", type=str, default=None)
    ap.add_argument("--output", type=str, default="momo-sneeze-kite-final.mp4")
    args = ap.parse_args()

    ep_dir = Path(args.episode) if args.episode else EP_DIR
    audio_dir = ep_dir / "audio"
    clips_dir = ep_dir / "clips"
    for d in (audio_dir, clips_dir):
        d.mkdir(parents=True, exist_ok=True)

    manifest = resolve_manifest(ep_dir)
    clips = manifest["clips"]
    print(f"[1/5] Manifest resolved: {len(clips)} clips, {manifest['total_duration_sec']}s, {manifest['word_count']} words, 0 placeholders")

    refs = manifest["characters"]
    for c in refs:
        p = ep_dir / c["reference_image"]
        if not p.exists():
            sys.exit(f"missing reference sheet {p}")
    print(f"[2/5] Reference sheets present: " + ", ".join(f"{c['id']}={c['reference_image']}" for c in refs))

    missing = [ep_dir / c["image"] for c in clips if not (ep_dir / c["image"]).exists()]
    if missing:
        sys.exit(f"missing clip images: {missing}")

    if not args.skip_tts:
        asyncio.run(synth_all(clips, audio_dir))
    for c in clips:
        vo = audio_dir / f"vo_{c['scene_id']:02d}_trim.wav"
        d = probe_duration(vo)
        print(f"[3/5] VO clip {c['scene_id']:02d}: {d:.2f}s (fits 5s window: {'yes' if d <= 4.45 else 'NO'})")

    # Generate word-level pop-caption SRT files from edge-tts timing.
    generate_srt(ep_dir, audio_dir, clips)
    print(f"[3b/5] Pop-caption SRT files generated for {len(clips)} clips")

    rendered = []
    for c in clips:
        out = render_clip(c, ep_dir, audio_dir, clips_dir)
        rendered.append(out)
        print(f"[4/5] Rendered {out.name}: {probe_duration(out):.2f}s")

    concat_list = clips_dir / "concat.txt"
    concat_list.write_text("".join(f"file '{p.as_posix()}'\n" for p in rendered), encoding="utf-8")
    base = clips_dir / "base_concat.mp4"
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(base)])

    final = ep_dir / args.output
    graph = (
        "[1:a]aloop=loop=-1:size=2e+09,volume=0.30[bg];"
        "[bg][0:a]sidechaincompress=threshold=0.08:ratio=6:attack=20:release=250:makeup=1[ducked];"
        "[0:a][ducked]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
    )
    run([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(base), "-i", str(BGM),
        "-filter_complex", graph,
        "-map", "0:v", "-map", "[aout]",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-threads", "2",
        str(final),
    ])
    print(f"[5/5] Final: {final.name}: {probe_duration(final):.2f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
