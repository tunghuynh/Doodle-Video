"""Remotion: cài bộ công cụ (một lần), xuất ảnh xem thử, render hình, ghép tiếng, đóng gói mã nguồn."""
import shutil
import zipfile

from .core import KIT, SKILL, Video, VIDEOS, chrome, die, log, read_json, safe_name, sh, sha, write_json

FINAL_WIDTH = 1080  # --final: 1080 px chiều ngang (9:16 → 1080x1920)


def ensure_kit():
    KIT.mkdir(parents=True, exist_ok=True)
    for f in ("package.json", "package-lock.json", "stills.mjs"):
        shutil.copy2(SKILL / "kit" / f, KIT / f)
    shutil.copytree(SKILL / "kit" / "src", KIT / "src", dirs_exist_ok=True)
    (KIT / "src" / "video").mkdir(exist_ok=True)
    key = sha(KIT / "package.json", KIT / "package-lock.json")
    stamp = KIT / ".installed"
    if not (KIT / "node_modules").exists() or not stamp.exists() or stamp.read_text() != key:
        log("cài Remotion (một lần, ~20 giây)…")
        sh(["npm", "ci", "--no-audit", "--no-fund", "--loglevel=error"], cwd=KIT)
        stamp.write_text(key)


def stage(v: Video):
    """Đưa scene + meta (đã điền độ dài thật) + timeline vào kit."""
    tl = v.timeline()
    meta = {**v.meta, "durationInFrames": tl["durationInFrames"]}
    dst = KIT / "src" / "video"
    shutil.copy2(v.dir / "scene.tsx", dst / "scene.tsx")
    write_json(dst / "meta.json", meta)
    write_json(dst / "timeline.json", tl)
    return meta


def scale_for(v, scale, final):
    return round(FINAL_WIDTH / v.meta["width"], 4) if final else scale


def gl_for(v):
    """Cảnh 3D (@remotion/three) cần WebGL; máy không GPU dùng swangle."""
    return "swangle" if "@remotion/three" in (v.dir / "scene.tsx").read_text(encoding="utf-8") else "-"


def still(v: Video, frames, scale=1.0):
    ensure_kit()
    stage(v)
    sh(["node", "stills.mjs", str(v.build), str(scale), chrome() or "-", *[str(f) for f in frames]], cwd=KIT,
       env={"DOODLE_GL": gl_for(v)})


def render(v: Video, scale=1.0, final=False):
    ensure_kit()
    scale = scale_for(v, scale, final)
    crf, jq = (18, 95) if final else (20, 80)
    key = sha(v.dir / "scene.tsx", v.dir / "meta.json", v.timeline_path,
              *[KIT / "src" / f for f in ("doodle-kit.tsx", "Root.tsx", "timeline.ts")], scale, crf)
    out = v.build / "video.mp4"
    if v.stamp("render") == key and out.exists():
        log("hình: dùng cache")
        return out
    stage(v)
    tmp = v.build / "video.tmp.mp4"
    cmd = ["npx", "remotion", "render", "src/index.ts", "Video", str(tmp), "--codec=h264", f"--crf={crf}",
           f"--jpeg-quality={jq}", "--concurrency=2", f"--scale={scale}"]
    if chrome():
        cmd.append(f"--browser-executable={chrome()}")
    if gl_for(v) != "-":
        cmd.append(f"--gl={gl_for(v)}")
    log(f"render hình (scale {scale}, crf {crf})…")
    sh(cmd, cwd=KIT)
    tmp.rename(out)
    v.set_stamp("render", key)
    return out


def cover_png(v: Video, scale=1.0, final=False):
    """Xuất ảnh bìa <id>-cover.png (dùng làm thumbnail) nếu meta có cover."""
    tl = v.timeline()
    if not tl.get("coverFrames"):
        return None
    ensure_kit()
    stage(v)
    frame = max(0, tl["coverFrames"] - 1)
    sh(["node", "stills.mjs", str(v.build), str(scale_for(v, scale, final)), chrome() or "-", str(frame)], cwd=KIT,
       env={"DOODLE_GL": gl_for(v)})
    out = v.dir / f"{v.name}-cover.png"
    shutil.copy2(v.build / f"still-{frame}.png", out)
    log(f"ảnh bìa: {out}")
    return out


def mux(v: Video):
    video, mix = v.build / "video.mp4", v.build / "mix.wav"
    if not video.exists() or not mix.exists():
        die("thiếu video.mp4 hoặc mix.wav — chạy `all` hoặc các bước trước.")
    tmp = v.final_mp4.with_name(v.final_mp4.stem + ".tmp.mp4")
    sh(["ffmpeg", "-y", "-v", "error", "-i", str(video), "-i", str(mix), "-map", "0:v", "-map", "1:a",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(tmp)])
    tmp.rename(v.final_mp4)
    log(f"video: {v.final_mp4}")


def pack(v: Video):
    with zipfile.ZipFile(v.source_zip, "w", zipfile.ZIP_DEFLATED) as z:
        for f in Video.SRC + [o for o in Video.OPTIONAL if (v.dir / o).exists()]:
            z.write(v.dir / f, f)
        z.writestr("README.txt", "Gói mã nguồn video doodle. Để sửa: dùng skill doodle-video-vi, chạy\n"
                   "  python3 <skill>/scripts/build.py restore <file này>\n"
                   "rồi sửa scene.tsx / lines.json / audio.json và chạy `build.py all <id>`.\n")
    log(f"mã nguồn: {v.source_zip} ({v.source_zip.stat().st_size // 1024} KB)")


def restore(zip_path, force=False):
    with zipfile.ZipFile(zip_path) as z:
        import json
        meta = json.loads(z.read("meta.json"))
        d = VIDEOS / safe_name(meta["id"])
        if d.exists() and not force:
            die(f"{d} đã tồn tại (thêm --force để ghi đè).")
        d.mkdir(parents=True, exist_ok=True)
        for f in Video.SRC + [o for o in Video.OPTIONAL if o in z.namelist()]:
            (d / f).write_bytes(z.read(f))
    log(f"đã khôi phục vào {d}")
    return d
