#!/usr/bin/env python3
# Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
# Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial
"""
DirectCut Wave 3 Phase D — Offline AI Audio Asset Library Generator (CC0-1.0)

Generates 30 original, royalty-free audio assets into samples/audio-library/:
  - 5 Instrumental AI BGMs synthesized locally via YuE2 Studio headless MCP
    (E:/ai/YuE2 Studio/YuE2-Studio.exe, 127.0.0.1:8791) and mastered to -14 LUFS.
  - 25 frame-accurate editing SFX (Transition Whoosh, Impact, Riser, UI, Ambience)
    combining real harmonic textures extracted from the AI stems with 48kHz stereo
    DSP physical envelopes & filters, trimmed with FFmpeg and peak-normalized to -1 dBFS.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import random
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request
import wave
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "samples" / "audio-library"
MANIFEST_PATH = OUT_DIR / "manifest.json"
YUE_STUDIO_EXE = Path(r"E:\ai\YuE2 Studio\YuE2-Studio.exe")
YUE_MCP_URL = "http://127.0.0.1:8791/mcp"
SAMPLE_RATE = 48000

BGM_SPECS = [
    {
        "id": "bgm_lofi_chill",
        "name_en": "Lo-Fi Study Chill",
        "name_zh": "舒缓 Lo-Fi 节拍",
        "bpm": 90,
        "tags": ["lofi", "chill", "study", "vlog", "warm"],
        "style": "Instrumental, lo-fi chillhiphop beats, warm electric Rhodes piano, muted bass guitar, vinyl boom bap drums, relaxed cozy groove, 90 BPM, no vocals, no singing, no choir, no spoken words.",
    },
    {
        "id": "bgm_tech_pulse",
        "name_en": "Tech Pulse Grid",
        "name_zh": "科技脉冲合成器",
        "bpm": 118,
        "tags": ["tech", "review", "electronic", "clean", "modern"],
        "style": "Instrumental, modern tech electronic underscore, clean arpeggiated analog synth, tight punchy sub bass, crisp minimal electronic percussion, focused sleek futuristic pulse, 118 BPM, no vocals, no singing, no choir, no spoken words.",
    },
    {
        "id": "bgm_cinematic_rise",
        "name_en": "Cinematic Horizon",
        "name_zh": "电影史诗铺陈",
        "bpm": 96,
        "tags": ["cinematic", "epic", "trailer", "strings", "documentary"],
        "style": "Instrumental, cinematic orchestral film score, expressive cello and wide lush string ensemble, resonant grand piano, deep timpani pulses, inspiring emotional arc, 96 BPM, no vocals, no singing, no choir, no spoken words.",
    },
    {
        "id": "bgm_upbeat_vlog",
        "name_en": "Sunny Acoustic Vlog",
        "name_zh": "阳光轻快 Vlog",
        "bpm": 124,
        "tags": ["upbeat", "sunny", "vlog", "acoustic", "happy"],
        "style": "Instrumental, upbeat indie acoustic pop, bright strummed steel acoustic guitar, bouncy bassline, crisp handclaps and live groove drums, cheerful sunny optimistic energy, 124 BPM, no vocals, no singing, no choir, no spoken words.",
    },
    {
        "id": "bgm_suspense_tension",
        "name_en": "Deep Investigation Bed",
        "name_zh": "悬疑调查张力",
        "bpm": 84,
        "tags": ["suspense", "mystery", "dark", "tension", "doc"],
        "style": "Instrumental, atmospheric mystery documentary underscore, deep brooding synth pad, muted pizzicato strings, subtle ticking marimba pulse, tense investigative mood, 84 BPM, no vocals, no singing, no choir, no spoken words.",
    },
]


def find_ffmpeg() -> tuple[str, str]:
    ff = shutil.which("ffmpeg")
    fp = shutil.which("ffprobe")
    if ff and fp:
        return ff, fp
    raise RuntimeError("ffmpeg/ffprobe not found on PATH.")


def call_yue_mcp(method: str, params: dict | None = None, timeout: int = 65) -> dict:
    payload = {
        "jsonrpc": "2.0",
        "id": int(time.time() * 1000) % 1000000,
        "method": method,
        "params": params or {},
    }
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        YUE_MCP_URL,
        data=data,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "Accept": "application/json, text/event-stream",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
    obj = json.loads(raw)
    if "error" in obj:
        raise RuntimeError(f"YuE2 MCP error ({method}): {obj['error']}")
    return obj.get("result", {})


def call_yue_tool(name: str, arguments: dict | None = None, timeout: int = 65) -> dict:
    res = call_yue_mcp("tools/call", {"name": name, "arguments": arguments or {}}, timeout=timeout)
    if res.get("isError"):
        raise RuntimeError(f"YuE2 tool {name} failed: {res.get('content')}")
    texts = [c.get("text", "") for c in res.get("content", []) if c.get("type") == "text"]
    if texts:
        try:
            return json.loads(texts[0])
        except Exception:
            return {"text": "\n".join(texts)}
    return res.get("structuredContent", res)


def ensure_yue_running() -> tuple[bool, subprocess.Popen | None]:
    try:
        call_yue_tool("studio_status", timeout=3)
        return True, None
    except Exception:
        if not YUE_STUDIO_EXE.exists():
            raise RuntimeError(f"YuE2-Studio.exe missing at {YUE_STUDIO_EXE}")
        flags = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0
        proc = subprocess.Popen(
            [str(YUE_STUDIO_EXE), "--headless"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=flags,
        )
        for _ in range(35):
            time.sleep(1.0)
            try:
                call_yue_tool("studio_status", timeout=3)
                return False, proc
            except Exception:
                continue
        raise RuntimeError("Timed out starting YuE2-Studio.exe --headless")


def _extract_song_list(res: object) -> list[dict]:
    if isinstance(res, list):
        return [x for x in res if isinstance(x, dict)]
    if isinstance(res, dict):
        for key in ("songs", "items", "data", "results"):
            val = res.get(key)
            if isinstance(val, list):
                return [x for x in val if isinstance(x, dict)]
    return []


def _extract_dict_field(res: object, *keys: str) -> str:
    if isinstance(res, dict):
        for k in keys:
            v = res.get(k)
            if isinstance(v, str) and v.strip():
                return v.strip()
        for sub_k in ("song", "data", "result", "file"):
            sub = res.get(sub_k)
            if isinstance(sub, dict):
                for k in keys:
                    v = sub.get(k)
                    if isinstance(v, str) and v.strip():
                        return v.strip()
    elif isinstance(res, list):
        for item in res:
            if isinstance(item, dict):
                for k in keys:
                    v = item.get(k)
                    if isinstance(v, str) and v.strip():
                        return v.strip()
    return ""


def generate_5_bgms_with_yue2(raw_dir: Path, ffmpeg: str) -> list[Path]:
    raw_dir.mkdir(parents=True, exist_ok=True)
    mastered_wavs: list[Path] = []
    pending_specs: list[dict] = []
    for spec in BGM_SPECS:
        existing_ogg = OUT_DIR / f"{spec['id']}.ogg"
        if existing_ogg.exists() and existing_ogg.stat().st_size > 10_000:
            clean_wav = raw_dir / f"{spec['id']}_clean.wav"
            subprocess.run(
                [ffmpeg, "-y", "-v", "error", "-i", str(existing_ogg), "-ar", str(SAMPLE_RATE), "-ac", "2", "-c:a", "pcm_s16le", str(clean_wav)],
                check=True,
            )
            mastered_wavs.append(clean_wav)
            print(f"[PhaseD] Reusing existing BGM {spec['id']}.ogg ({existing_ogg.stat().st_size} bytes)", flush=True)
        else:
            pending_specs.append(spec)

    if not pending_specs:
        return mastered_wavs

    print("[PhaseD] Connecting to local YuE2 Studio...", flush=True)
    was_running, _proc = ensure_yue_running()
    try:
        call_yue_tool("engine_resume", {})
        st = call_yue_tool("studio_status", {})
        if not (isinstance(st, dict) and st.get("engine")):
            print("[PhaseD] Booting local YuE2 GPU engine via engine_restart...", flush=True)
            call_yue_tool("engine_restart", {})
            for _ in range(45):
                time.sleep(1.5)
                st = call_yue_tool("studio_status", {})
                if isinstance(st, dict) and st.get("engine"):
                    print("[PhaseD] YuE2 engine online:", json.dumps(st["engine"]), flush=True)
                    break
            else:
                raise RuntimeError("YuE2 engine did not initialize within 65s after engine_restart")

        existing_songs = _extract_song_list(call_yue_tool("library_songs_list", {"limit": 30}))
        existing_by_title = {str(s.get("title", "")): s for s in existing_songs}

        for idx, spec in enumerate(BGM_SPECS, start=1):
            ogg_out = OUT_DIR / f"{spec['id']}.ogg"
            if ogg_out.exists() and ogg_out.stat().st_size > 10_000:
                continue

            target_title = f"DirectCut_{spec['id']}"
            song_id = None
            prev = existing_by_title.get(target_title)
            if prev and prev.get("id"):
                song_id = prev["id"]
                print(f"[PhaseD] Reusing YuE2 library song for {spec['id']}: {song_id}", flush=True)
            else:
                print(f"[PhaseD] Generating AI BGM {idx}/5: {spec['id']} ({spec['bpm']} BPM)...", flush=True)
                job_res = call_yue_tool(
                    "song_create",
                    {
                        "title": target_title,
                        "style": spec["style"],
                        "lyrics": "[Intro]\n\n[Verse]\n\n[Outro]\n",
                        "music_source": {"kind": "local"},
                        "cot": "full",
                        "solver": "ab2",
                        "steps": 28,
                        "duration_seconds": 24,
                        "seed": 20261200 + idx,
                        "lm_seed": 20261200 + idx,
                        "harmony": {"strength": 8, "section_strength": 6, "outside_bonus": 2},
                    },
                    timeout=30,
                )
                job_id = job_res.get("job_id") or job_res.get("id") if isinstance(job_res, dict) else None
                song_id = job_res.get("song_id") if isinstance(job_res, dict) else None
                t0 = time.time()
                while time.time() - t0 < 260:
                    if job_id:
                        wres = call_yue_tool("studio_wait", {"job_id": job_id, "timeout_seconds": 45}, timeout=60)
                        job_obj = wres.get("job") if isinstance(wres, dict) and isinstance(wres.get("job"), dict) else (wres if isinstance(wres, dict) else {})
                        status = job_obj.get("status") or (wres.get("status") if isinstance(wres, dict) else None)
                        if job_obj.get("song_id"):
                            song_id = job_obj["song_id"]
                        elif isinstance(job_obj.get("song_ids"), list) and job_obj["song_ids"]:
                            song_id = job_obj["song_ids"][0]
                        if status in ("completed", "done", "succeeded"):
                            break
                        if status in ("failed", "error", "cancelled"):
                            raise RuntimeError(f"YuE2 job failed for {spec['id']}: {wres}")
                    else:
                        call_yue_tool("studio_wait", {"until": "song_jobs", "timeout_seconds": 45}, timeout=60)
                        break

                if not song_id:
                    songs = _extract_song_list(call_yue_tool("library_songs_list", {"limit": 30}))
                    for s in songs:
                        if s.get("title") == target_title and s.get("id"):
                            song_id = s.get("id")
                            break
            if not song_id:
                raise RuntimeError(f"Could not resolve generated song_id for {spec['id']}")

            files_res = call_yue_tool("library_song_files", {"song_id": song_id})
            cand_audio = _extract_dict_field(files_res, "audio", "audio_path", "mix_path", "wav_path", "flac_path", "path", "file")
            exported_wav = Path(cand_audio) if cand_audio else Path("")

            if not cand_audio or not exported_wav.is_file():
                exp_dir = raw_dir / f"exp_{spec['id']}"
                exp_dir.mkdir(parents=True, exist_ok=True)
                exp_res = call_yue_tool(
                    "song_export",
                    {
                        "song_id": song_id,
                        "folder": str(exp_dir),
                        "format": "wav",
                        "sample_rate": SAMPLE_RATE,
                        "bit_depth": "24",
                        "loudness": {"target_lufs": -14.0, "ceiling_dbtp": -1.0},
                    },
                    timeout=60,
                )
                exp_id = _extract_dict_field(exp_res, "export_id", "id")
                cand_exp = _extract_dict_field(exp_res, "path", "file", "output_path", "audio")
                if exp_id and not cand_exp:
                    for _ in range(30):
                        time.sleep(1.0)
                        try:
                            eg = call_yue_tool("song_export_get", {"export_id": exp_id}, timeout=15)
                            cand_exp = _extract_dict_field(eg, "path", "file", "output_path", "audio")
                            st_exp = _extract_dict_field(eg, "status")
                            if cand_exp and Path(cand_exp).is_file():
                                break
                            if st_exp in ("failed", "error", "cancelled"):
                                break
                        except Exception:
                            break
                if cand_exp and Path(cand_exp).is_file():
                    exported_wav = Path(cand_exp)
                else:
                    wavs = list(exp_dir.glob("*.wav"))
                    if wavs:
                        exported_wav = wavs[0]

            if not exported_wav.is_file():
                raise RuntimeError(f"Audio source missing for {spec['id']}: files={files_res}")

            # Trim to clean 18s highlight loop with 0.15s fade-in, 1.5s smooth fade-out & -14 LUFS loudness normalization
            clean_wav = raw_dir / f"{spec['id']}_clean.wav"
            subprocess.run(
                [
                    ffmpeg, "-y", "-v", "error", "-i", str(exported_wav),
                    "-ss", "1.0", "-t", "18.0",
                    "-af", "afade=t=in:st=0:d=0.15,afade=t=out:st=16.4:d=1.6,loudnorm=I=-14:TP=-1.0:LRA=11",
                    "-ar", str(SAMPLE_RATE), "-ac", "2", "-c:a", "pcm_s16le",
                    str(clean_wav),
                ],
                check=True,
            )
            mastered_wavs.append(clean_wav)

            subprocess.run(
                [
                    ffmpeg, "-y", "-v", "error", "-i", str(clean_wav),
                    "-ar", str(SAMPLE_RATE), "-ac", "2", "-c:a", "libopus", "-b:a", "96k",
                    str(ogg_out),
                ],
                check=True,
            )
            print(f"[PhaseD] Mastered BGM {spec['id']}.ogg ({ogg_out.stat().st_size} bytes)", flush=True)
    finally:
        try:
            call_yue_tool("engine_pause", {})
        except Exception:
            pass
        if not was_running:
            subprocess.run([str(YUE_STUDIO_EXE), "--stop"], capture_output=True)
    return mastered_wavs


def load_wav_stereo(path: Path) -> list[tuple[float, float]]:
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        n = wf.getnframes()
        raw = wf.readframes(n)
    if sw != 2:
        return [(0.0, 0.0)] * SAMPLE_RATE
    vals = struct.unpack(f"<{n * ch}h", raw)
    out: list[tuple[float, float]] = []
    if ch == 1:
        for v in vals:
            s = v / 32768.0
            out.append((s, s))
    else:
        for i in range(0, len(vals), ch):
            out.append((vals[i] / 32768.0, vals[i + 1] / 32768.0))
    return out


def save_wav_stereo(path: Path, samples: list[tuple[float, float]]) -> None:
    peak = max((max(abs(l), abs(r)) for l, r in samples), default=1.0)
    scale = 0.89 / peak if peak > 1e-6 else 1.0  # ~ -1.0 dBFS target
    buf = bytearray()
    for l, r in samples:
        il = max(-32767, min(32767, int(round(l * scale * 32767.0))))
        ir = max(-32767, min(32767, int(round(r * scale * 32767.0))))
        buf.extend(struct.pack("<hh", il, ir))
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(bytes(buf))


def synth_sfx_hybrid(
    spec: dict,
    ai_beds: list[list[tuple[float, float]]],
    rng: random.Random,
    bed_idx: int,
) -> list[tuple[float, float]]:
    dur = spec["dur"]
    kind = spec["id"]
    n = int(round(dur * SAMPLE_RATE))
    bed = ai_beds[bed_idx % len(ai_beds)] if ai_beds else [(0.0, 0.0)]
    bn = max(1, len(bed))
    off = (bed_idx * 31337) % bn
    out: list[tuple[float, float]] = [(0.0, 0.0)] * n

    lp_l = 0.0
    lp_r = 0.0
    bp_prev_l = 0.0
    bp_prev_r = 0.0
    phase = 0.0
    phase2 = 0.0

    for i in range(n):
        t = i / SAMPLE_RATE
        u = i / max(1, n - 1)
        bl, br = bed[(off + i) % bn]
        wn_l = rng.uniform(-1.0, 1.0)
        wn_r = rng.uniform(-1.0, 1.0)
        # Organic AI+noise texture
        tex_l = 0.55 * bl + 0.45 * wn_l
        tex_r = 0.55 * br + 0.45 * wn_r

        sl = 0.0
        sr = 0.0

        if kind.startswith("whoosh"):
            bell = math.sin(math.pi * u) ** (1.4 if "fast" in kind or "whip" in kind else 1.8)
            if "reverse" in kind:
                bell = (u ** 2.1) * (1.0 - max(0.0, (u - 0.94) / 0.06))
            f_cut = 140.0 + 3800.0 * (math.sin(math.pi * u) ** 1.3)
            alpha = min(0.95, 2.0 * math.pi * f_cut / SAMPLE_RATE)
            lp_l += alpha * (tex_l - lp_l)
            lp_r += alpha * (tex_r - lp_r)
            hp_l = lp_l - bp_prev_l * 0.65
            hp_r = lp_r - bp_prev_r * 0.65
            bp_prev_l = lp_l
            bp_prev_r = lp_r
            pan = 0.0
            if "whip" in kind:
                pan = (2.0 * u - 1.0) * 0.75
            sub_hz = 110.0 - 55.0 * u
            phase += 2.0 * math.pi * sub_hz / SAMPLE_RATE
            sub = math.sin(phase) * (0.45 if "cinematic" in kind else 0.18)
            if "glitch" in kind and ((i // 960) % 2 == 1):
                hp_l *= -0.9
                hp_r *= 1.15
            sl = (hp_l * (1.0 - max(0.0, pan)) + sub) * bell
            sr = (hp_r * (1.0 + min(0.0, pan)) + sub) * bell

        elif kind.startswith("impact"):
            if "sub_drop" in kind:
                freq = 125.0 * math.exp(-t * 2.2) + 28.0
                env = math.exp(-t * 2.1)
                phase += 2.0 * math.pi * freq / SAMPLE_RATE
                sl = math.sin(phase) * env + 0.12 * bl * math.exp(-t * 5.0)
                sr = sl
            elif "cinema_boom" in kind:
                freq = 92.0 * math.exp(-t * 1.4) + 32.0
                env = (1.0 - math.exp(-t * 120.0)) * math.exp(-t * 1.55)
                phase += 2.0 * math.pi * freq / SAMPLE_RATE
                alpha = 0.16
                lp_l += alpha * (tex_l - lp_l)
                lp_r += alpha * (tex_r - lp_r)
                sl = (math.sin(phase) * 0.72 + lp_l * 0.55) * env
                sr = (math.sin(phase) * 0.72 + lp_r * 0.55) * env
            elif "metal_clang" in kind:
                env = math.exp(-t * 3.8)
                ratios = (1.0, 1.47, 2.09, 2.86, 3.74)
                val = 0.0
                for ri, rat in enumerate(ratios):
                    val += math.sin(2.0 * math.pi * (420.0 * rat) * t) * (0.35 / (ri + 1)) * math.exp(-t * (2.5 + ri * 1.8))
                sl = val + 0.15 * bl * math.exp(-t * 8.0)
                sr = val * 0.96 - 0.15 * br * math.exp(-t * 8.0)
            else:  # punch_hit / bass_slam
                freq = 160.0 * math.exp(-t * 14.0) + 48.0
                phase += 2.0 * math.pi * freq / SAMPLE_RATE
                env = math.exp(-t * (9.5 if "punch" in kind else 4.2))
                crack = tex_l * math.exp(-t * 55.0) * 0.65
                sl = math.tanh((math.sin(phase) * env * 1.6) + crack)
                sr = math.tanh((math.sin(phase) * env * 1.6) + crack * 0.9)

        elif kind.startswith("riser"):
            env = (u ** 2.3) * min(1.0, (1.0 - u) * 30.0)
            if "reverse_cymbal" in kind:
                alpha = min(0.92, 0.06 + 0.8 * (u ** 1.5))
                lp_l += alpha * (tex_l - lp_l)
                lp_r += alpha * (tex_r - lp_r)
                shimmer = math.sin(2.0 * math.pi * (2400.0 + 3600.0 * u) * t) * 0.14
                sl = (lp_l + shimmer) * env
                sr = (lp_r - shimmer * 0.8) * env
            elif "glitch_build" in kind:
                rate = 6.0 + 36.0 * u
                gate = 1.0 if math.sin(2.0 * math.pi * rate * t) > -0.2 else 0.15
                freq = 110.0 * (2.0 ** (3.5 * u))
                phase += 2.0 * math.pi * freq / SAMPLE_RATE
                sl = (math.sin(phase) * 0.6 + tex_l * 0.45) * gate * env
                sr = (math.sin(phase) * 0.6 + tex_r * 0.45) * gate * env
            else:
                freq = (80.0 if "tension" in kind else 140.0) * (2.0 ** (3.8 * u))
                phase += 2.0 * math.pi * freq / SAMPLE_RATE
                phase2 += 2.0 * math.pi * (freq * 1.008) / SAMPLE_RATE
                saw = (phase % (2.0 * math.pi)) / math.pi - 1.0
                saw2 = (phase2 % (2.0 * math.pi)) / math.pi - 1.0
                alpha = min(0.9, 0.03 + 0.78 * (u ** 1.6))
                lp_l += alpha * ((0.55 * saw + 0.45 * bl) - lp_l)
                lp_r += alpha * ((0.55 * saw2 + 0.45 * br) - lp_r)
                sl = lp_l * env
                sr = lp_r * env

        elif kind.startswith("ui_"):
            if kind == "ui_pop_bubble":
                freq = 420.0 + 680.0 * (1.0 - math.exp(-t * 28.0))
                phase += 2.0 * math.pi * freq / SAMPLE_RATE
                env = math.exp(-t * 22.0)
                sl = math.sin(phase) * env
                sr = sl
            elif kind == "ui_click_crisp":
                env = math.exp(-t * 95.0)
                sl = (math.sin(2.0 * math.pi * 1850.0 * t) * 0.6 + wn_l * 0.45) * env
                sr = sl * 0.96
            elif kind == "ui_typewriter_tick":
                env = math.exp(-t * 115.0)
                sl = (math.sin(2.0 * math.pi * 2400.0 * t) * 0.5 + wn_l * 0.65) * env
                sr = (math.sin(2.0 * math.pi * 2380.0 * t) * 0.5 + wn_r * 0.65) * env
            elif kind == "ui_camera_shutter":
                e1 = math.exp(-t * 75.0) if t < 0.055 else 0.0
                t2 = max(0.0, t - 0.06)
                e2 = math.exp(-t2 * 80.0) if t >= 0.06 else 0.0
                sl = (wn_l * 0.65 + math.sin(2.0 * math.pi * 1350.0 * t) * 0.35) * (e1 + 0.85 * e2)
                sr = (wn_r * 0.65 + math.sin(2.0 * math.pi * 1380.0 * t) * 0.35) * (e1 + 0.85 * e2)
            elif kind == "ui_notification_chime":
                s1 = math.sin(2.0 * math.pi * 880.0 * t) * math.exp(-t * 5.2)
                s2 = math.sin(2.0 * math.pi * 1318.5 * max(0.0, t - 0.07)) * (math.exp(-max(0.0, t - 0.07) * 4.5) if t >= 0.07 else 0.0)
                sl = 0.55 * s1 + 0.55 * s2 + 0.05 * bl * math.exp(-t * 6.0)
                sr = 0.52 * s1 + 0.58 * s2 + 0.05 * br * math.exp(-t * 6.0)
            else:  # ui_success_sparkle
                notes = [523.25, 659.25, 783.99, 1046.5]
                val = 0.0
                for ni, nf in enumerate(notes):
                    st = ni * 0.065
                    if t >= st:
                        dt = t - st
                        val += math.sin(2.0 * math.pi * nf * dt) * math.exp(-dt * 4.8) * 0.42
                sl = val + 0.06 * bl * math.exp(-t * 3.0)
                sr = val * 0.96 + 0.06 * br * math.exp(-t * 3.0)

        else:  # ambience
            fade = min(1.0, t / 0.25) * min(1.0, (dur - t) / 0.35)
            if kind == "amb_vinyl_crackle":
                pop = (rng.uniform(-1.0, 1.0) * 0.95) if rng.random() < 0.0028 else 0.0
                lp_l = 0.85 * lp_l + 0.15 * (wn_l * 0.14 + bl * 0.18 + pop)
                lp_r = 0.85 * lp_r + 0.15 * (wn_r * 0.14 + br * 0.18 + pop * 0.7)
                sl, sr = lp_l * fade, lp_r * fade
            elif kind == "amb_rain_soft":
                lp_l += 0.22 * (wn_l - lp_l)
                lp_r += 0.22 * (wn_r - lp_r)
                sl = (lp_l * 0.55 + bl * 0.18) * fade
                sr = (lp_r * 0.55 + br * 0.18) * fade
            elif kind == "amb_cyber_hum":
                mod = 0.85 + 0.15 * math.sin(2.0 * math.pi * 0.45 * t)
                h = (
                    0.45 * math.sin(2.0 * math.pi * 55.0 * t)
                    + 0.25 * math.sin(2.0 * math.pi * 110.2 * t)
                    + 0.12 * math.sin(2.0 * math.pi * 220.5 * t)
                ) * mod
                sl = (h + bl * 0.24) * fade
                sr = (h + br * 0.24) * fade
            else:  # amb_studio_room_tone
                lp_l += 0.05 * (wn_l * 0.35 - lp_l)
                lp_r += 0.05 * (wn_r * 0.35 - lp_r)
                sl = (lp_l + bl * 0.12) * fade
                sr = (lp_r + br * 0.12) * fade

        out[i] = (sl, sr)

    return out


SFX_SPECS = [
    {"id": "whoosh_soft", "name_en": "Soft Air Whoosh", "name_zh": "轻柔空气扫过", "category": "transition", "dur": 0.75, "tags": ["whoosh", "air", "smooth"]},
    {"id": "whoosh_fast", "name_en": "Fast Whip Whoosh", "name_zh": "极速甩镜飞掠", "category": "transition", "dur": 0.45, "tags": ["whoosh", "whip", "fast"]},
    {"id": "whoosh_cinematic", "name_en": "Cinematic Deep Whoosh", "name_zh": "电影厚重转场风声", "category": "transition", "dur": 1.15, "tags": ["whoosh", "deep", "trailer"]},
    {"id": "whoosh_whip_pan", "name_en": "Stereo Whip Pan", "name_zh": "左右声道甩镜", "category": "transition", "dur": 0.50, "tags": ["pan", "stereo", "whip"]},
    {"id": "whoosh_glitch", "name_en": "Digital Glitch Whoosh", "name_zh": "数字故障切音", "category": "transition", "dur": 0.55, "tags": ["glitch", "cyber", "cut"]},
    {"id": "whoosh_reverse", "name_en": "Reverse Suction Cut", "name_zh": "倒放吸气转场", "category": "transition", "dur": 0.85, "tags": ["reverse", "suction", "transition"]},
    {"id": "impact_sub_drop", "name_en": "Sub Bass Drop", "name_zh": "超重低音下潜", "category": "impact", "dur": 1.35, "tags": ["bass", "drop", "sub"]},
    {"id": "impact_cinema_boom", "name_en": "Trailer Cinema Boom", "name_zh": "预告片巨响轰鸣", "category": "impact", "dur": 1.80, "tags": ["boom", "epic", "trailer"]},
    {"id": "impact_punch_hit", "name_en": "Crisp Punch Impact", "name_zh": "清脆重拳冲击", "category": "impact", "dur": 0.45, "tags": ["hit", "punch", "action"]},
    {"id": "impact_metal_clang", "name_en": "Metallic Industrial Hit", "name_zh": "金属撞击余震", "category": "impact", "dur": 1.10, "tags": ["metal", "clang", "hit"]},
    {"id": "impact_bass_slam", "name_en": "Low End Slam", "name_zh": "重低音锤击", "category": "impact", "dur": 0.90, "tags": ["slam", "bass", "hit"]},
    {"id": "riser_tension", "name_en": "Suspense Tension Riser", "name_zh": "悬疑张力拉升", "category": "riser", "dur": 2.40, "tags": ["riser", "tension", "build"]},
    {"id": "riser_synth_sweep", "name_en": "Analog Synth Sweep Up", "name_zh": "合成器上行推高", "category": "riser", "dur": 2.00, "tags": ["synth", "sweep", "up"]},
    {"id": "riser_reverse_cymbal", "name_en": "Reverse Cymbal Swell", "name_zh": "倒放吊镲渐强", "category": "riser", "dur": 1.80, "tags": ["cymbal", "reverse", "swell"]},
    {"id": "riser_glitch_build", "name_en": "Cyber Stutter Riser", "name_zh": "赛博碎拍加速爬升", "category": "riser", "dur": 1.60, "tags": ["glitch", "stutter", "riser"]},
    {"id": "ui_pop_bubble", "name_en": "Bubble Pop", "name_zh": "气泡弹出音", "category": "ui", "dur": 0.24, "tags": ["pop", "bubble", "text"]},
    {"id": "ui_click_crisp", "name_en": "Crisp UI Click", "name_zh": "清脆按键点击", "category": "ui", "dur": 0.14, "tags": ["click", "button", "ui"]},
    {"id": "ui_notification_chime", "name_en": "Glass Two-Tone Chime", "name_zh": "清亮双音提示", "category": "ui", "dur": 0.70, "tags": ["chime", "alert", "ui"]},
    {"id": "ui_typewriter_tick", "name_en": "Typewriter Key Tick", "name_zh": "打字机机械敲击", "category": "ui", "dur": 0.12, "tags": ["typewriter", "tick", "caption"]},
    {"id": "ui_camera_shutter", "name_en": "DSLR Shutter Snap", "name_zh": "单反相机快门", "category": "ui", "dur": 0.28, "tags": ["camera", "shutter", "photo"]},
    {"id": "ui_success_sparkle", "name_en": "Sparkle Arpeggio Chime", "name_zh": "闪耀成功琶音", "category": "ui", "dur": 0.85, "tags": ["sparkle", "success", "chime"]},
    {"id": "amb_vinyl_crackle", "name_en": "Vintage Vinyl Crackle", "name_zh": "复古黑胶底噪", "category": "ambience", "dur": 5.00, "tags": ["vinyl", "retro", "ambience"]},
    {"id": "amb_rain_soft", "name_en": "Soft Studio Rain", "name_zh": "柔和窗外细雨", "category": "ambience", "dur": 5.00, "tags": ["rain", "calm", "ambience"]},
    {"id": "amb_cyber_hum", "name_en": "Sci-Fi Room Drone", "name_zh": "科幻机房低频嗡鸣", "category": "ambience", "dur": 5.00, "tags": ["scifi", "drone", "hum"]},
    {"id": "amb_studio_room_tone", "name_en": "Broadcast Room Tone", "name_zh": "广播级演播室底噪", "category": "ambience", "dur": 4.00, "tags": ["roomtone", "studio", "clean"]},
]


def probe_ogg(ffprobe: str, ffmpeg: str, path: Path) -> tuple[float, float]:
    p = subprocess.run(
        [ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        capture_output=True, text=True, check=True,
    )
    dur = float(p.stdout.strip())
    v = subprocess.run(
        [ffmpeg, "-v", "info", "-i", str(path), "-af", "volumedetect", "-f", "null", "NUL" if os.name == "nt" else "/dev/null"],
        capture_output=True, text=True,
    )
    m = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", v.stderr)
    mean_db = float(m.group(1)) if m else -30.0
    if mean_db <= -60.0 or dur <= 0.05:
        raise RuntimeError(f"Audio QA failed for {path.name}: dur={dur}s mean_volume={mean_db} dB")
    return round(dur, 3), round(mean_db, 2)


def main() -> int:
    ffmpeg, ffprobe = find_ffmpeg()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="dc_ai_audio_") as tmp:
        raw_dir = Path(tmp)
        bgm_wavs = generate_5_bgms_with_yue2(raw_dir, ffmpeg)
        ai_beds = [load_wav_stereo(p) for p in bgm_wavs]

        rng = random.Random(20261217)
        items = []

        for spec in BGM_SPECS:
            ogg = OUT_DIR / f"{spec['id']}.ogg"
            dur, mean_db = probe_ogg(ffprobe, ffmpeg, ogg)
            digest = hashlib.sha256(ogg.read_bytes()).hexdigest()
            items.append({
                "id": spec["id"],
                "name_en": spec["name_en"],
                "name_zh": spec["name_zh"],
                "category": "bgm",
                "duration": dur,
                "bpm": spec["bpm"],
                "tags": spec["tags"],
                "filename": ogg.name,
                "bytes": ogg.stat().st_size,
                "sha256": digest,
                "mean_db": mean_db,
                "generator": "YuE2 Studio (local AI)",
                "sample_rate": SAMPLE_RATE,
                "channels": 2,
            })

        for idx, spec in enumerate(SFX_SPECS):
            raw_sfx = raw_dir / f"{spec['id']}_raw.wav"
            samples = synth_sfx_hybrid(spec, ai_beds, rng, idx)
            save_wav_stereo(raw_sfx, samples)
            ogg = OUT_DIR / f"{spec['id']}.ogg"
            subprocess.run(
                [
                    ffmpeg, "-y", "-v", "error", "-i", str(raw_sfx),
                    "-af", "silenceremove=start_periods=1:start_threshold=-55dB,afade=t=in:st=0:d=0.004",
                    "-ar", str(SAMPLE_RATE), "-ac", "2", "-c:a", "libopus", "-b:a", "96k",
                    str(ogg),
                ],
                check=True,
            )
            dur, mean_db = probe_ogg(ffprobe, ffmpeg, ogg)
            digest = hashlib.sha256(ogg.read_bytes()).hexdigest()
            items.append({
                "id": spec["id"],
                "name_en": spec["name_en"],
                "name_zh": spec["name_zh"],
                "category": spec["category"],
                "duration": dur,
                "bpm": None,
                "tags": spec["tags"],
                "filename": ogg.name,
                "bytes": ogg.stat().st_size,
                "sha256": digest,
                "mean_db": mean_db,
                "generator": "AI Texture + 48kHz DSP",
                "sample_rate": SAMPLE_RATE,
                "channels": 2,
            })

    total_bytes = sum(it["bytes"] for it in items)
    manifest = {
        "version": 1,
        "license": "CC0-1.0",
        "generated_by": "DirectCut Offline AI Audio Pipeline (YuE2 Studio + 48kHz DSP)",
        "count": len(items),
        "total_bytes": total_bytes,
        "items": items,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[PhaseD] SUCCESS: generated {len(items)} audio assets ({total_bytes / 1024:.1f} KB) -> {MANIFEST_PATH}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
