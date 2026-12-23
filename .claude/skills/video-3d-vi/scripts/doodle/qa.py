"""Kiểm tra chất lượng video thành phẩm.

Luôn chạy (cục bộ, không cần mạng): kích thước, độ dài hình/tiếng, có tiếng, độ ồn (LUFS), quãng lặng dài.
Tuỳ chọn --qa: nhờ Gemini phiên âm lại tiếng trong video rồi so với lines.json (bắt lỗi đọc sai/thiếu/dư).
"""
import base64
import difflib
import json
import re
import subprocess
import unicodedata

from . import gemini
from .core import Video, log, voice_config, warn


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                        "stream=codec_type,width,height,duration:format=duration", "-of", "json", str(path)],
                       capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def loudness(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True)
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
    p = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r.stderr)
    return (float(m[-1]) if m else None), (float(p[-1]) if p else None)


def long_silences(path, min_len=2.0):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
                        f"silencedetect=n=-45dB:d={min_len}", "-f", "null", "-"], capture_output=True, text=True)
    return re.findall(r"silence_duration: ([\d.]+)", r.stderr)


def norm(s):
    s = unicodedata.normalize("NFC", s).lower()
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", s)).strip()


def transcribe(path, cfg):
    """Phiên âm bằng Gemini; trả về văn bản hoặc None nếu không gọi được."""
    q = cfg["qa"]
    wav = path.with_suffix(".qa.wav")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000", str(wav)], check=True)
    b64 = base64.b64encode(wav.read_bytes()).decode()
    wav.unlink()
    parts = [{"inline_data": {"mime_type": "audio/wav", "data": b64}}]
    for i, model in enumerate((q["model"], q["fallback_model"])):
        body = {"contents": [{"parts": parts if i == 0 else
                              [{"text": "Chép lại nguyên văn lời thoại tiếng Việt trong đoạn âm thanh. "
                                        "Bỏ qua nhạc và hiệu ứng. Chỉ trả về lời thoại."}] + parts}]}
        try:
            resp = gemini.generate(model, body)
            return "".join(p.get("text", "") for p in resp["candidates"][0]["content"]["parts"]).strip()
        except gemini.ApiError as e:
            if e.kind in ("nokey", "network"):
                log(f"bỏ qua phiên âm kiểm tra: {e}")
                return None
            log(f"model {model} không dùng được ({e}); thử model khác…")
        except (KeyError, IndexError):
            continue
    return None


def run(v: Video, transcript=False):
    mp4 = v.final_mp4
    if not mp4.exists():
        warn("chưa có video thành phẩm để kiểm tra.")
        return
    info = probe(mp4)
    streams = {s["codec_type"]: s for s in info["streams"]}
    tl = v.timeline()
    ok = True
    if "audio" not in streams:
        warn("QA: video không có luồng tiếng.")
        return
    dv, da = float(streams["video"].get("duration", 0)), float(streams["audio"].get("duration", 0))
    if abs(dv - da) > 0.25:
        warn(f"QA: hình {dv:.2f}s lệch tiếng {da:.2f}s.")
        ok = False
    if abs(dv - tl["duration"]) > 0.25:
        warn(f"QA: độ dài video {dv:.2f}s khác timeline {tl['duration']:.2f}s.")
        ok = False
    w, h = streams["video"]["width"], streams["video"]["height"]
    if v.meta["height"] > v.meta["width"] and h <= w:
        warn(f"QA: video phải là dọc 9:16 nhưng đang là {w}x{h}.")
        ok = False
    lufs, peak = loudness(mp4)
    if lufs is not None and not -19 <= lufs <= -13:
        warn(f"QA: độ ồn {lufs:.1f} LUFS lệch xa mục tiêu -16.")
        ok = False
    if peak is not None and peak > -0.5:
        warn(f"QA: đỉnh âm {peak:.1f} dBFS — nguy cơ méo tiếng.")
        ok = False
    sil = long_silences(mp4)
    if sil:
        warn(f"QA: có {len(sil)} quãng lặng ≥ 2s (dài nhất {max(map(float, sil)):.1f}s).")
        ok = False
    log(f"QA cục bộ: {w}x{h}, {dv:.1f}s, {lufs} LUFS, đỉnh {peak} dBFS" + (" — OK" if ok else ""))

    if transcript:
        cfg = voice_config(v.meta)
        heard = transcribe(mp4, cfg)
        if heard is None:
            return
        want = norm(" ".join(ln["text"] for ln in v.lines))
        got = norm(heard)
        ratio = difflib.SequenceMatcher(None, want, got).ratio()
        log(f"QA phiên âm: giống {ratio:.0%} (ngưỡng {cfg['qa']['min_similarity']:.0%})")
        if ratio < cfg["qa"]["min_similarity"]:
            warn(f"QA: giọng đọc lệch lời thoại. Mong đợi: «{want}» — nghe được: «{got}». "
                 "Thử đổi engine/giọng hoặc viết lại câu khó đọc (số, từ viết tắt, tiếng Anh).")
