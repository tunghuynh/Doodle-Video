"""Timeline: thời điểm từng câu thoại → mọi thứ khác (cảnh, SFX, phụ đề, độ dài video) neo vào đó.

Đầu vào: lines.json (+ build/voice/*.wav nếu đã có, nếu chưa thì ước lượng).
Đầu ra: build/timeline.json
  {fps, duration, durationInFrames, estimated, coverFrames, cover, lines:{v1:{start,end}}, captions:[{startFrame,endFrame,text}], captionY}

lines.json: mỗi câu {name, text, at?, pad?}. "at" = ép giây bắt đầu; "pad" = giây chờ thêm SAU câu (để
cảnh kịp vẽ xong trước khi sang câu kế).

Ảnh bìa (hook): meta.cover = {hook, sub?, seconds?}. Cover chạy trước, độ dài ≥ seconds (mặc định 1.8s). Nếu có câu
lời tên "hook" thì nó được đọc trên ảnh bìa và cover kéo dài đến hết câu. Scene bắt đầu SAU cover; lineFrame() trong kit
đã trừ phần cover. Lưu ý: "at" dạng số ở audio.json/lines.json là giây TOÀN video (gồm cover).

Neo thời gian (dùng được ở audio.json "at" và trong scene qua lineFrame()):
  "v2"  = lúc câu v2 bắt đầu;  "v2+0.3" = trễ 0.3s;  "v2.end-0.7" = 0.7s trước khi câu v2 kết thúc.
"""
import re
from pathlib import Path

from .core import Video, log, strip_tags, warn, write_json
from .tts import duration

DEFAULT_TIMING = {"lead": 0.3, "gap": 0.35, "tail": 0.9}
ANCHOR = re.compile(r"^([A-Za-z0-9_]+)(?:\.(start|end))?\s*([+-]\s*\d+(?:\.\d+)?)?$")


def estimate(text):
    """Ước lượng khi chưa có giọng: ~0.4 s/từ + 0.4 s."""
    return 0.4 * len(text.split()) + 0.4


def chunk_caption(text, start, end, max_chars):
    """Chia một câu thành các đoạn phụ đề ≤ max_chars ký tự; thời lượng chia theo số ký tự."""
    words, chunks, cur = text.split(), [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if cur and len(cand) > max_chars:
            chunks.append(cur)
            cur = w
        else:
            cur = cand
        if re.search(r"[.!?…]$", cur) and len(cur) > max_chars * 0.4:  # ngắt ở cuối mệnh đề
            chunks.append(cur)
            cur = ""
    if cur:
        chunks.append(cur)
    if len(chunks) > 1 and len(chunks[-1]) <= 6:  # tránh đoạn mồ côi kiểu "vui!"
        chunks[-2:] = [chunks[-2] + " " + chunks[-1]]
    total = sum(len(c) for c in chunks) or 1
    out, t = [], start
    for c in chunks:
        d = (end - start) * len(c) / total
        out.append((t, t + d, c))
        t += d
    return out


def build(v: Video):
    meta, fps = v.meta, v.fps
    tm = {**DEFAULT_TIMING, **meta.get("timing", {})}
    est = False
    lines = {}

    def dur(ln):
        nonlocal est
        wav = v.build / "voice" / f"{ln['name']}.wav"
        if wav.exists():
            return duration(wav)
        est = True
        return estimate(strip_tags(ln["text"]))

    cover = meta.get("cover")
    cover_s, hook_name = 0.0, None
    if cover:
        cover_s = float(cover.get("seconds", 1.8))
        if any(ln["name"] == "hook" for ln in v.lines):  # câu "hook" được đọc ngay trên ảnh bìa
            hook_name = "hook"
            hook = next(ln for ln in v.lines if ln["name"] == "hook")
            d = dur(hook)
            lines["hook"] = {"start": 0.3, "end": round(0.3 + d, 3)}
            cover_s = max(cover_s, 0.3 + d + 0.5)
    t = cover_s + tm["lead"]
    for ln in v.lines:
        if ln["name"] == hook_name:
            continue
        d = dur(ln)
        start = float(ln["at"]) if "at" in ln else t
        lines[ln["name"]] = {"start": round(start, 3), "end": round(start + d, 3)}
        t = start + d + tm["gap"] + float(ln.get("pad", 0))
    last_end = max((x["end"] for x in lines.values()), default=0)
    auto = meta.get("durationInFrames") in (None, "auto")
    total = last_end + tm["tail"] if auto else meta["durationInFrames"] / fps
    nframes = round(total * fps) if auto else meta["durationInFrames"]
    if not auto and last_end > total - 0.3:
        warn(f"giọng kết thúc {last_end:.2f}s, quá sát/vượt độ dài video {total:.2f}s — đặt "
             '"durationInFrames": "auto" để tự tính.')

    cap_cfg = meta.get("captions", {})
    enabled = cap_cfg.get("enabled", True)
    portrait = meta["height"] > meta["width"]
    max_chars = cap_cfg.get("maxChars", 22 if portrait else 42)
    caps = []
    if enabled:
        for ln in v.lines:
            if ln["name"] == hook_name:
                continue
            s, e = lines[ln["name"]]["start"], lines[ln["name"]]["end"]
            for a, b, c in chunk_caption(strip_tags(ln["text"]), s, e, max_chars):
                caps.append({"startFrame": round(a * fps), "endFrame": round(b * fps), "text": c})
    tl = {"fps": fps, "duration": round(total, 3), "durationInFrames": nframes, "estimated": est,
          "lines": lines, "captions": caps, "captionY": cap_cfg.get("y", 0.78),
          "coverFrames": round(cover_s * fps), "cover": ({"hook": cover["hook"], "sub": cover.get("sub")} if cover else None)}
    write_json(v.timeline_path, tl)
    log(f"timeline: {nframes} khung ({total:.1f}s)" + (" — ƯỚC LƯỢNG, chưa có giọng thật" if est else ""))
    return tl


def resolve(spec, tl):
    """Số giây (số) hoặc neo "v2+0.3" → giây."""
    if isinstance(spec, (int, float)):
        return float(spec)
    m = ANCHOR.match(str(spec).strip())
    if not m or m.group(1) not in tl["lines"]:
        raise ValueError(f"neo thời gian không hợp lệ: {spec!r} (câu có sẵn: {', '.join(tl['lines'])})")
    base = tl["lines"][m.group(1)][m.group(2) or "start"]
    off = float(m.group(3).replace(" ", "")) if m.group(3) else 0.0
    return base + off
