"""Tạo giọng đọc: 3 engine (gemini, edge, zerotts) + chuỗi dự phòng + cache theo từng câu.

Mọi engine ghi build/voice/<tên câu>.wav (mono 16-bit). Sau đó dùng chung một bước cắt lặng đầu/cuối
để thời lượng câu phản ánh đúng phần có tiếng (timeline dựa vào đó).
"""
import asyncio
import base64
import io
import json
import os
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

from . import gemini
from .core import CONFIG, HOME, MODELS, VIDEOS, Video, ensure_pip, log, read_json, sh, sha, voice_config, warn, write_json, die

TRIM_VERSION = "t1"  # đổi khi đổi thuật toán cắt lặng → tạo lại cache


class TtsError(Exception):
    def __init__(self, why):
        super().__init__(why)
        self.why = why


# ---------- hậu xử lý chung ----------
def read_wav(path):
    with wave.open(str(path)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        return x, w.getframerate()


def write_wav(path, x, sr):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


def trim_silence(path, thresh=0.008, head=0.05, tail=0.12):
    x, sr = read_wav(path)
    idx = np.nonzero(np.abs(x) > thresh)[0]
    if len(idx) == 0:
        return
    a = max(0, idx[0] - int(head * sr))
    b = min(len(x), idx[-1] + int(tail * sr))
    write_wav(path, x[a:b], sr)


def duration(path):
    with wave.open(str(path)) as w:
        return w.getnframes() / w.getframerate()


# ---------- engine: edge ----------
def run_edge(lines, outdir, cfg, video):
    ensure_pip("edge_tts", "edge-tts")
    import edge_tts  # noqa: PLC0415

    e = cfg["edge"]
    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or None  # aiohttp bỏ qua proxy env

    async def one(item):
        mp3 = outdir / f"{item['name']}.mp3"
        last = None
        for _ in range(3):
            try:
                await edge_tts.Communicate(item["text"], e["name"], rate=e["rate"], pitch=e["pitch"],
                                           proxy=proxy).save(str(mp3))
                if mp3.stat().st_size > 0:
                    return mp3
            except Exception as ex:  # noqa: BLE001
                last = ex
                await asyncio.sleep(1.5)
        raise TtsError(f"edge-tts lỗi ở câu {item['name']} ({last}); kiểm tra tên miền speech.platform.bing.com "
                       "đã được cho phép")

    async def main():
        for item in lines:  # tuần tự: ít kết nối, tránh bị giới hạn
            mp3 = await one(item)
            sh(["ffmpeg", "-y", "-v", "error", "-i", str(mp3), "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le",
                str(outdir / f"{item['name']}.wav")])
            mp3.unlink()

    try:
        asyncio.run(main())
    finally:
        for f in outdir.glob("*.mp3"):
            f.unlink()


# ---------- engine: gemini ----------
def gemini_profile(video):
    p = video.dir / "voice-profile.md"
    return p if p.exists() else CONFIG / "gemini-profile.md"


def gemini_body(g, text, profile_tpl):
    if g.get("prompt_mode", "profile") == "metadata":
        return {
            "contents": [{"role": "user", "parts": [{"text": text, "speech_metadata": {"style": g.get("style", "")}}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"voice": g["voice"]}}},
        }
    return {
        "contents": [{"parts": [{"text": profile_tpl.replace("{text}", text)}]}],
        "generationConfig": {"responseModalities": ["AUDIO"],
                             "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": g["voice"]}}}},
    }


def gemini_audio(resp, default_rate):
    """Trả về bytes WAV từ phản hồi (WAV có header hoặc PCM L16 thô)."""
    try:
        parts = resp["candidates"][0]["content"]["parts"]
    except (KeyError, IndexError, TypeError):
        raise TtsError("phản hồi Gemini không có audio (model có thể từ chối hoặc chỉ trả văn bản)")
    for part in parts:
        inline = part.get("inlineData") or part.get("inline_data")
        if inline and inline.get("data"):
            raw = base64.b64decode(inline["data"])
            if raw[:4] == b"RIFF":
                return raw
            m = re.search(r"rate=(\d+)", inline.get("mimeType") or inline.get("mime_type") or "")
            buf = io.BytesIO()
            with wave.open(buf, "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(int(m.group(1)) if m else default_rate)
                w.writeframes(raw)
            return buf.getvalue()
    raise TtsError("phản hồi Gemini không chứa dữ liệu âm thanh")


def run_gemini(lines, outdir, cfg, video):
    g = cfg["gemini"]
    tpl = gemini_profile(video).read_text(encoding="utf-8")
    for item in lines:
        try:
            resp = gemini.generate(g["model"], gemini_body(g, item["text"], tpl))
        except gemini.ApiError as e:
            if e.kind == "nokey":
                raise TtsError("thiếu API key (điền config/tts.local.json hoặc đặt GEMINI_API_KEY)")
            raise TtsError(f"gọi Gemini lỗi ở câu {item['name']}: {e} (kiểm tra key, model và tên miền "
                           "generativelanguage.googleapis.com đã được cho phép)")
        wav = outdir / f"{item['name']}.wav"
        wav.write_bytes(gemini_audio(resp, int(g.get("sample_rate", 24000))))
        tempo = float(g.get("tempo", 1.0))
        if tempo != 1.0:  # đọc nhanh/chậm hơn, giữ nguyên cao độ
            tmp = wav.with_suffix(".tempo.wav")
            sh(["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-af", f"atempo={tempo}", "-c:a", "pcm_s16le", str(tmp)])
            tmp.replace(wav)


# ---------- engine: zerotts (offline, CPU) ----------
ZT_LONG = 200  # câu dài hơn số ký tự này thì cắt thành đoạn ngắn (mô hình được huấn luyện trên câu ngắn)


def zerotts_dir():
    return MODELS / "zerotts"


def ensure_zerotts():
    """Cài gói + tải model một lần (~1 GB, cần huggingface.co, hf.co và *.hf.co được cho phép)."""
    ensure_pip("zerotts", "zerotts")
    from importlib.metadata import version  # noqa: PLC0415
    if int(version("tokenizers").split(".")[0]) >= 1:  # tokenizers 1.x làm gãy zerotts (thiếu get_vocab)
        sh([sys.executable, "-m", "pip", "install", "--break-system-packages", "-q", "tokenizers>=0.20,<1.0"])
    d = zerotts_dir()
    if not (d / "config.json").exists():
        log("tải model ZeroTTS (~1 GB, một lần mỗi chat)…")
        from huggingface_hub import snapshot_download  # noqa: PLC0415
        from zerotts.hub import DEFAULT_REPO_ID, DEFAULT_REVISION  # noqa: PLC0415
        try:
            # local_dir = file thật, không symlink (onnxruntime từ chối đường dẫn symlink thoát khỏi thư mục model)
            snapshot_download(DEFAULT_REPO_ID, revision=DEFAULT_REVISION, local_dir=str(d))
        except Exception as e:  # noqa: BLE001
            raise TtsError(f"không tải được model ZeroTTS ({type(e).__name__}); cần cho phép huggingface.co, hf.co "
                           "và *.hf.co ở Settings > Capabilities")


def run_zerotts(lines, outdir, cfg, video):
    ensure_zerotts()
    from zerotts import ZeroTTS, normalize_vi_text  # noqa: PLC0415
    from zerotts.chunking import chunk_text, clean_segment_punctuation, normalize_punctuation  # noqa: PLC0415

    z = cfg["zerotts"]
    log("ZeroTTS chạy CPU, chậm (~4x thời gian thực trên 2 lõi) — chờ chút…")
    tts = ZeroTTS.from_pretrained(str(zerotts_dir()))
    sr = tts.sample_rate
    for item in lines:
        text = normalize_vi_text(item["text"])
        parts = [text]
        if len(text) > ZT_LONG:
            parts = [clean_segment_punctuation(x) for x in chunk_text(normalize_punctuation(text), max_chunk_sec=15)]
        out = []
        for part in parts:
            a = np.asarray(tts.synthesize(part, voice=z["voice"], cfg_scale=float(z["cfg_scale"]))).reshape(-1)
            out += [a.astype(np.float32), np.zeros(int(0.15 * sr), np.float32)]
        write_wav(outdir / f"{item['name']}.wav", np.concatenate(out[:-1]), sr)


# ---------- engine: vieneu (offline, CPU) ----------
def vieneu_python():
    """VieNeu cần tokenizers < 1.0 nên cài vào venv riêng, cài một lần."""
    venv = HOME / "vieneu-venv"
    py = venv / "bin" / "python"
    if not (venv / ".ok").exists():
        log("cài VieNeu-TTS vào venv riêng (một lần)…")
        sh([sys.executable, "-m", "venv", str(venv)])
        sh([str(py), "-m", "pip", "install", "-q", "vieneu==3.9.0", "tokenizers<1.0"])
        (venv / ".ok").touch()
    return py


def run_vieneu(lines, outdir, cfg, video):
    """VieNeu-TTS. `pitch` > 1 nâng cao độ + formant (nghe trẻ con hơn), `tempo` là tốc độ.
    Mỗi câu trong lines.json có thể thêm "say" (bản để đọc, chứa [cười] / [thở dài]; phụ đề vẫn dùng "text"),
    "pitch", "tempo" để diễn cảm riêng."""
    c = cfg["vieneu"]
    jobs = outdir / "vieneu-jobs.json"
    write_json(jobs, {"voice": c["name"], "temperature": float(c.get("temperature", 0.8)),
                      "items": [{"text": ln.get("say", ln["text"]), "voice": ln.get("voice", c["name"]), "out": str(outdir / f"{ln['name']}.raw.wav")}
                                for ln in lines]})
    log("VieNeu-TTS chạy CPU (lần đầu phải tải model)…")
    sh([str(vieneu_python()), "-I", str(Path(__file__).with_name("vieneu_worker.py")), str(jobs)])
    for ln in lines:
        raw = outdir / f"{ln['name']}.raw.wav"
        pitch = float(ln.get("pitch", c.get("pitch", 1.0)))
        tempo = float(ln.get("tempo", c.get("tempo", 1.0)))
        sr = read_wav(raw)[1]
        flt = f"asetrate={round(sr * pitch)},aresample={sr},atempo={tempo / pitch:.4f}"
        sh(["ffmpeg", "-y", "-v", "error", "-i", str(raw), "-af", flt, "-ac", "1", "-c:a", "pcm_s16le",
            str(outdir / f"{ln['name']}.wav")])
        raw.unlink()
    jobs.unlink()


ENGINES = {"vieneu": run_vieneu, "edge": run_edge, "gemini": run_gemini, "zerotts": run_zerotts}
CHAINS = {"vieneu": ["vieneu", "edge", "zerotts"], "gemini": ["gemini", "edge", "zerotts"], "edge": ["edge", "zerotts"], "zerotts": ["zerotts", "edge"]}


def line_hash(engine, cfg, text, video):
    if engine == "gemini":
        part = (json.dumps(cfg["gemini"], sort_keys=True), gemini_profile(video))
    elif engine == "edge":
        part = (json.dumps(cfg["edge"], sort_keys=True),)
    elif engine == "vieneu":
        part = (json.dumps(cfg["vieneu"], sort_keys=True),)
    else:
        part = (json.dumps(cfg["zerotts"], sort_keys=True),)
    return sha(text, engine, TRIM_VERSION, *part)


def synth(video: Video, engine=None):
    """Tạo/cập nhật giọng cho mọi câu. Trả về engine đã dùng."""
    cfg = voice_config(video.meta)
    want = engine or cfg["engine"]
    chain = CHAINS[want] if cfg["fallback"] else [want]
    outdir = video.build / "voice"
    outdir.mkdir(exist_ok=True)
    done = video.stamp("voice", {})
    used = None
    for i, eng in enumerate(chain):
        hashes = {ln["name"]: line_hash(eng, cfg, json.dumps(ln, ensure_ascii=False, sort_keys=True) if eng == "vieneu"
                                        else ln["text"], video) for ln in video.lines}
        todo = [ln for ln in video.lines if done.get(ln["name"]) != hashes[ln["name"]]
                or not (outdir / f"{ln['name']}.wav").exists()]
        if not todo:
            log(f"giọng đọc ({eng}): dùng cache")
            used = eng
            break
        log(f"tạo giọng ({eng}) cho {len(todo)} câu…")
        try:
            ENGINES[eng](todo, outdir, cfg, video)
            for ln in todo:
                trim_silence(outdir / f"{ln['name']}.wav")
                done[ln["name"]] = hashes[ln["name"]]
            used = eng
            break
        except (TtsError, subprocess.CalledProcessError, OSError, KeyError) as e:
            for f in outdir.glob("*.mp3"):
                f.unlink()
            why = e.why if isinstance(e, TtsError) else f"{type(e).__name__}: {e}"
            if i + 1 >= len(chain):
                die(f"giọng '{eng}' thất bại ({why}) và không còn giọng dự phòng (chuỗi: {' → '.join(chain)}).")
            warn(f"giọng {eng} lỗi — {why}. Chuyển sang {chain[i + 1]}; hãy BÁO người dùng.")
    video.set_stamp("voice", done)
    video.set_stamp("voice_engine", used)
    if used != want:
        warn(f"video này dùng giọng dự phòng '{used}' thay cho '{want}'.")
    return used
