#!/usr/bin/env python3
"""Quy trình một lệnh cho video doodle 9:16 (Remotion + giọng Việt + nhạc/SFX + phụ đề).

  build.py new <slug>                  tạo /home/claude/videos/<slug> từ dự án mẫu
  build.py still <slug> F [F ...]      ảnh xem thử (build/still-F.png)
  build.py all <slug> [opts]           voice → timeline → mix → render → ghép → gói → QA
  build.py voice|timeline|mix|render|mux|cover|pack|qa <slug>   chạy riêng từng bước
  build.py restore <file-source.zip>   dựng lại video từ gói mã nguồn
  build.py list                        liệt kê video
  build.py prep [--zerotts] [--vieneu] cài sẵn bộ công cụ (+ model zerotts / vieneu) — dùng trong script thiết lập môi trường

opts:  --engine gemini|edge|zerotts|vieneu   đổi giọng cho lần chạy này (không sửa meta.json)
       --final                      bản cuối: 1080x1920, crf 18 (nên dùng cho bản giao)
       --scale 1.5                  hệ số phóng tuỳ ý (mặc định 1.0 = 720x1280)
       --qa                         thêm kiểm tra phiên âm bằng Gemini (cần key)

Mỗi bước có cache theo hash; bộ công cụ cài MỘT lần trong $DOODLE_HOME.
"""
import argparse
import shutil
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from doodle import audio, qa, render, timeline, tts  # noqa: E402
from doodle.core import SKILL, VIDEOS, WARNINGS, Video, die, log, read_json, safe_name, write_json  # noqa: E402


def cmd_new(a):
    d = VIDEOS / a.slug
    if d.exists():
        die(f"{d} đã tồn tại.")
    shutil.copytree(SKILL / "examples" / "house", d)
    m = read_json(d / "meta.json")
    m["id"] = safe_name(a.slug)
    write_json(d / "meta.json", m)
    log(f"đã tạo {d}")
    print("Sửa: scene.tsx (hình), lines.json (lời), audio.json (nhạc/SFX), meta.json (id, giọng, phụ đề).")


def cmd_list(_):
    dirs = sorted(p for p in VIDEOS.iterdir() if (p / "scene.tsx").exists()) if VIDEOS.exists() else []
    if not dirs:
        print("(chưa có video nào)")
    for d in dirs:
        size = sum(f.stat().st_size for f in d.rglob("*") if f.is_file()) / 1e6
        print(f"{d.name:30s} {size:7.1f} MB   mp4: {'có' if any(d.glob('*.mp4')) else 'chưa'}")


def stages(a, v):
    return {
        "voice": lambda: (tts.synth(v, a.engine), timeline.build(v)),
        "timeline": lambda: timeline.build(v),
        "mix": lambda: audio.mix(v),
        "render": lambda: render.render(v, a.scale, a.final),
        "mux": lambda: render.mux(v),
        "cover": lambda: render.cover_png(v, a.scale, a.final),
        "pack": lambda: render.pack(v),
        "qa": lambda: qa.run(v, transcript=True),
    }


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("new").add_argument("slug")
    sub.add_parser("list")
    sp = sub.add_parser("prep")
    sp.add_argument("--zerotts", action="store_true")
    sp.add_argument("--vieneu", action="store_true")
    s = sub.add_parser("restore")
    s.add_argument("zip")
    s.add_argument("--force", action="store_true")
    s = sub.add_parser("still")
    s.add_argument("slug")
    s.add_argument("frames", nargs="+", type=int)
    s.add_argument("--scale", type=float, default=1.0)
    for name in ("voice", "timeline", "mix", "render", "mux", "cover", "pack", "qa", "all"):
        s = sub.add_parser(name)
        s.add_argument("slug")
        s.add_argument("--scale", type=float, default=1.0)
        s.add_argument("--final", action="store_true")
        s.add_argument("--qa", action="store_true")
        s.add_argument("--engine", choices=["gemini", "edge", "zerotts", "vieneu"])
    a = p.parse_args()

    if a.cmd == "new":
        return cmd_new(a)
    if a.cmd == "list":
        return cmd_list(a)
    if a.cmd == "prep":
        render.ensure_kit()
        tts.ensure_pip("edge_tts", "edge-tts")
        if a.zerotts:
            tts.ensure_zerotts()
        if a.vieneu:
            tts.ensure_vieneu("q8")
        return log("sẵn sàng")
    if a.cmd == "restore":
        return render.restore(a.zip, a.force)
    v = Video(a.slug)
    if a.cmd == "still":
        timeline.build(v)  # chưa có giọng thì dùng thời lượng ước lượng
        return render.still(v, a.frames, a.scale)
    run = stages(a, v)
    order = ["voice", "mix", "render", "mux", "cover", "pack"] if a.cmd == "all" else [a.cmd]
    t0 = time.time()
    for name in order:
        t = time.time()
        run[name]()
        if a.cmd == "all":
            log(f"{name}: {time.time() - t:.1f}s")
    if a.cmd == "all":
        qa.run(v, transcript=a.qa)
        log(f"xong trong {time.time() - t0:.1f}s")
    if WARNINGS:
        print(f"\n⚠ {len(WARNINGS)} cảnh báo ở trên — phải báo người dùng.")


if __name__ == "__main__":
    main()
