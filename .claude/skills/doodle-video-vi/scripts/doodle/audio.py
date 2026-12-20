"""Âm thanh: nhạc nền + SFX tổng hợp bằng numpy, trộn với giọng đọc theo timeline, rồi chuẩn hoá âm lượng.

audio.json:
{
  "bpm": 112, "music_gain": 0.55, "melody_from_step": 4,
  "sfx": [{"type": "pop|sparkle|boing|scratch|whoosh", "at": "v2+0.3" | 1.5, "gain": 0.4, "d": 0.45}]
}
Giọng đọc lấy từ timeline (không khai báo trong audio.json). Nhạc tự nhỏ lại khi có giọng (ducking).
Đầu ra build/mix.wav: stereo 44.1 kHz, chuẩn hoá ~-16 LUFS (loudnorm 2 lượt), đỉnh ≤ -1.5 dBTP.
"""
import json
import re
import subprocess
import wave

import numpy as np
from scipy import signal

from .core import Video, die, log, sh, sha
from .timeline import resolve

LUFS, TP = -16.0, -1.5

SR = 44100
rng = np.random.default_rng(7)


def t_arr(d):
    return np.arange(int(SR * d)) / SR


def place(buf, snd, at, gain=1.0):
    i = int(at * SR)
    if i >= len(buf) or i < 0:
        return
    j = min(len(buf), i + len(snd))
    buf[i:j] += snd[: j - i] * gain


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


# ---------- nhạc cụ ----------
def pluck(freq, d=0.6, bright=1.0):
    t = t_arr(d)
    env = np.exp(-t * 7.0) * (1 - np.exp(-t * 400))
    y = (np.sin(2 * np.pi * freq * t)
         + 0.5 * bright * np.sin(2 * np.pi * freq * 2 * t) * np.exp(-t * 6)
         + 0.25 * bright * np.sin(2 * np.pi * freq * 4.01 * t) * np.exp(-t * 14))
    return (y * env).astype(np.float32)


def bass(freq, d=0.45):
    t = t_arr(d)
    return (np.sin(2 * np.pi * freq * t) * np.exp(-t * 5.5) * (1 - np.exp(-t * 300))).astype(np.float32)


def kick():
    t = t_arr(0.25)
    f = 120 * np.exp(-t * 22) + 45
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 16)).astype(np.float32)


def hat():
    t = t_arr(0.07)
    b, a = signal.butter(2, 7000 / (SR / 2), "high")
    return (signal.lfilter(b, a, rng.standard_normal(len(t))) * np.exp(-t * 60)).astype(np.float32)


def make_music(dur, bpm, melody_from):
    n = int(SR * dur)
    music = np.zeros(n, np.float32)
    beat = 60 / bpm
    chords = [(48, [60, 64, 67]), (45, [57, 60, 64]), (53, [57, 60, 65]), (55, [59, 62, 67])]  # C Am F G
    scale = [72, 74, 76, 79, 81, 84]  # C major pentatonic
    pat = [0, 2, 3, 2, 4, 3, 2, 1, 0, 2, 4, 5, 4, 3, 2, 0]
    for step in range(int(dur / (beat / 2)) + 1):
        at = step * beat / 2
        ch = chords[((step // 2) // 2) % 4]
        place(music, pluck(midi(ch[1][step % 3] + 12), 0.5), at, 0.28)
        if step % 4 == 0:
            place(music, bass(midi(ch[0])), at, 0.55)
        if step % 4 == 2:
            place(music, bass(midi(ch[0] + 7)), at, 0.35)
        if step % 2 == 0:
            place(music, kick(), at, 0.45)
        else:
            place(music, hat(), at, 0.12)
        if step >= melody_from and step % 2 == 0:
            place(music, pluck(midi(scale[pat[(step // 2) % len(pat)]]), 0.7, 1.2), at, 0.22)
    music *= 0.9
    fi, fo = int(0.15 * SR), int(0.9 * SR)
    music[:fi] *= np.linspace(0, 1, fi)
    music[-fo:] *= np.linspace(1, 0, fo)
    return music


# ---------- SFX ----------
def pop(f0=700, f1=220, d=0.14, **_):
    t = t_arr(d)
    f = f1 + (f0 - f1) * np.exp(-t * 35)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 28)).astype(np.float32)


def sparkle(**_):
    out = np.zeros(int(0.5 * SR), np.float32)
    for k, nn in enumerate([88, 91, 95, 100]):
        place(out, pluck(midi(nn), 0.3, 0.4), k * 0.055, 0.6)
    return out


def boing(d=0.3, **_):
    t = t_arr(d)
    f = 280 + 220 * np.sin(np.pi * np.minimum(t / d, 1)) ** 0.7 - 100 * (t / d)
    f = f * (1 + 0.03 * np.sin(2 * np.pi * 28 * t))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * (1 - np.exp(-t * 500))).astype(np.float32)


def scratch(d=0.4, **_):
    t = t_arr(d)
    b, a = signal.butter(2, [1800 / (SR / 2), 7000 / (SR / 2)], "band")
    y = signal.lfilter(b, a, rng.standard_normal(len(t)))
    stroke = np.abs(np.sin(2 * np.pi * (3.2 + 0.4 * np.sin(t * 2)) * t)) ** 0.6
    env = stroke * np.minimum(1, np.minimum(t / 0.04, (d - t) / 0.06))
    return (y * env).astype(np.float32)


def whoosh(d=0.5, **_):
    t = t_arr(d)
    nz = rng.standard_normal(len(t))
    a = 0.02 + 0.35 * np.sin(np.pi * t / d)
    out = np.zeros_like(nz)
    y = 0.0
    for i in range(len(t)):
        y += a[i] * (nz[i] - y)
        out[i] = y
    return (out * np.sin(np.pi * t / d) ** 2 * 3).astype(np.float32)


SFX = {"pop": pop, "sparkle": sparkle, "boing": boing, "scratch": scratch, "whoosh": whoosh}


def load(path):
    with wave.open(path) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        sr = w.getframerate()
    return signal.resample_poly(x, SR, sr).astype(np.float32)


def load(path):
    with wave.open(str(path)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        sr = w.getframerate()
    return signal.resample_poly(x, SR, sr).astype(np.float32)


def render_raw(cfg, out):
    dur = cfg["duration"]
    n = int(SR * dur)
    music = make_music(dur, cfg.get("bpm", 112), cfg.get("melody_from_step", 4))
    sfx = np.zeros(n, np.float32)
    for e in cfg.get("sfx", []):
        args = {k: v for k, v in e.items() if k not in ("type", "at", "gain")}
        place(sfx, SFX[e["type"]](**args), e["at_s"], e.get("gain", 0.4))
    voice = np.zeros(n, np.float32)
    mask = np.zeros(n, np.float32)
    for v in cfg["voice"]:
        x = load(v["wav"])
        x = x / (np.abs(x).max() + 1e-9) * 0.85
        place(voice, x, v["at"])
        i = int(v["at"] * SR)
        mask[i: i + len(x)] = 1
    k = int(0.12 * SR)
    smooth = np.convolve(mask, np.ones(k) / k, mode="same")
    duck = 1 - 0.55 * np.clip(smooth * 1.5, 0, 1)
    mix = voice + music * cfg.get("music_gain", 0.55) * duck + sfx * 0.9 * (1 - 0.3 * smooth)
    tail = int(0.3 * SR)
    mix[-tail:] *= np.linspace(1, 0, tail)
    mix = mix / (np.abs(mix).max() + 1e-9) * 0.89
    st = np.stack([mix, mix], axis=1)
    with wave.open(str(out), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((st * 32767).astype(np.int16).tobytes())


def loudnorm(src, dst):
    """Hai lượt: đo rồi áp dụng tuyến tính (không bơm âm lượng như một lượt)."""
    base = f"loudnorm=I={LUFS}:TP={TP}:LRA=11"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(src), "-af", base + ":print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True)
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)
    if m:
        s = json.loads(m.group(0))
        base += (f":measured_I={s['input_i']}:measured_TP={s['input_tp']}:measured_LRA={s['input_lra']}"
                 f":measured_thresh={s['input_thresh']}:offset={s['target_offset']}:linear=true")
    sh(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-af", base, "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le",
        str(dst)])


def mix(v: Video):
    tl = v.timeline()
    cfg = dict(v.audio)
    cfg["duration"] = tl["duration"]
    cfg["voice"] = [{"wav": str(v.build / "voice" / f"{n}.wav"), "at": span["start"]} for n, span in tl["lines"].items()]
    try:
        cfg["sfx"] = [{**e, "at_s": resolve(e["at"], tl)} for e in cfg.get("sfx", [])]
    except ValueError as err:
        die(f"audio.json: {err}")
    key = sha(json.dumps(cfg, sort_keys=True), __file__, *[__import__("pathlib").Path(x["wav"]) for x in cfg["voice"]])
    out = v.build / "mix.wav"
    if v.stamp("mix") == key and out.exists():
        log("nhạc/SFX: dùng cache")
        return out
    log("trộn nhạc + SFX + giọng, chuẩn hoá âm lượng…")
    raw = v.build / "mix.raw.wav"
    render_raw(cfg, raw)
    loudnorm(raw, out)
    raw.unlink()
    v.set_stamp("mix", key)
    return out
