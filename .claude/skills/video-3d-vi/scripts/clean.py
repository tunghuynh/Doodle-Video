#!/usr/bin/env python3
"""Dọn file thừa của video 3D.

  clean.py                      xoá build/ (file trung gian) của mọi video; GIỮ mã nguồn, mp4 và source.zip
  clean.py --all                xoá cả thư mục video (trừ video trong --keep)
  clean.py --all --keep a,b     giữ lại video a và b
  clean.py --deep               xoá thêm bộ công cụ ($VIDEO3D_HOME: node_modules, model giọng) — lần sau cài lại
  clean.py --dry-run            chỉ liệt kê, không xoá
Chỉ động vào $VIDEO3D_VIDEOS và $VIDEO3D_HOME.
"""
import argparse
import os
import shutil
from pathlib import Path

HOME = Path(os.environ.get("VIDEO3D_HOME", "/home/claude/.video3d")).resolve()
VIDEOS = Path(os.environ.get("VIDEO3D_VIDEOS", "/home/claude/videos3d")).resolve()


def size(p):
    if p.is_file():
        return p.stat().st_size
    return sum(f.stat().st_size for f in p.rglob("*") if f.is_file())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--keep", default="")
    ap.add_argument("--deep", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    keep = {k.strip() for k in a.keep.split(",") if k.strip()}

    targets = []
    if VIDEOS.exists():
        for d in sorted(p for p in VIDEOS.iterdir() if p.is_dir()):
            if a.all and d.name not in keep:
                targets.append(d)
            elif (d / "build").exists() and d.name not in keep:
                targets.append(d / "build")
    if a.deep and HOME.exists():
        targets.append(HOME)

    total = 0
    for t in targets:
        t = t.resolve()
        assert VIDEOS in t.parents or t == HOME or HOME in t.parents or VIDEOS == t.parent, t
        s = size(t)
        total += s
        print(("[dry-run] " if a.dry_run else "xoá ") + f"{t}  ({s / 1e6:.1f} MB)")
        if not a.dry_run:
            shutil.rmtree(t)
    print(f"{'Sẽ giải phóng' if a.dry_run else 'Đã giải phóng'} {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
