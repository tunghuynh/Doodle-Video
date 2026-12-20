"""Đường dẫn, log, cảnh báo và lớp Video dùng chung cho mọi module."""
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parents[2]
CONFIG = SKILL / "config"
HOME = Path(os.environ.get("DOODLE_HOME", "/home/claude/.doodle"))  # bộ công cụ dùng chung giữa các video
VIDEOS = Path(os.environ.get("DOODLE_VIDEOS", "/home/claude/videos"))  # mỗi video một thư mục
KIT = HOME / "kit"
MODELS = HOME / "models"

WARNINGS = []


def log(*a):
    print("•", *a, flush=True)


TAG_RE = re.compile(r"\s*\[[^\[\]]+\]")


def strip_tags(text):
    """Bỏ mọi tag cảm xúc dạng [cười] [thở dài]… (cho phụ đề, ước lượng thời gian, engine không hỗ trợ tag)."""
    return re.sub(r"\s+([,.!?;:])", r"\1", TAG_RE.sub("", text)).strip()


def warn(msg):
    """Mọi cảnh báo dùng đúng một dấu hiệu "⚠ CẢNH BÁO" để agent nhận ra và báo người dùng."""
    WARNINGS.append(msg)
    print(f"⚠ CẢNH BÁO: {msg}", flush=True)


def die(msg):
    sys.exit(f"LỖI: {msg}")


def sh(cmd, cwd=None, env=None):
    e = dict(os.environ)
    e.update(env or {})
    subprocess.run(cmd, cwd=cwd, env=e, check=True)


def sha(*items):
    h = hashlib.sha256()
    for it in items:
        if isinstance(it, Path):
            h.update(it.read_bytes() if it.exists() else b"<missing>")
        else:
            h.update(str(it).encode())
    return h.hexdigest()[:16]


def safe_name(s):
    return re.sub(r"[^\w\-. ]", "", str(s)).strip() or "video"


def read_json(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def write_json(p, obj):
    Path(p).write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def ensure_pip(module, package):
    """Cài gói pip một lần nếu chưa import được."""
    if subprocess.run([sys.executable, "-I", "-c", f"import {module}"], capture_output=True).returncode != 0:
        log(f"cài {package} (một lần)…")
        sh([sys.executable, "-m", "pip", "install", "--break-system-packages", "-q", package])


def chrome():
    for c in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if Path(c).exists():
            return c
    return None


def voice_config(meta):
    """Gộp config/voice.json với meta.json → "voice".
    Khoá phẳng (name, rate, voice, model…) chỉ áp cho engine ĐANG CHỌN; muốn chỉnh engine khác thì viết dạng lồng,
    ví dụ {"engine":"edge","zerotts":{"voice":"giahuy"}}."""
    base = read_json(CONFIG / "voice.json")
    over = meta.get("voice", {})
    cfg = {"engine": over.get("engine", base["engine"]), "fallback": over.get("fallback", base.get("fallback", True))}
    for eng in ("edge", "gemini", "zerotts", "vieneu", "qa"):
        sec = {**base.get(eng, {}), **(over.get(eng) if isinstance(over.get(eng), dict) else {})}
        if eng == cfg["engine"]:
            sec.update({k: v for k, v in over.items() if k in base.get(eng, {})})
        cfg[eng] = sec
    return cfg


class Video:
    """Một video = một thư mục: scene.tsx, meta.json, lines.json, audio.json (+ voice-profile.md tuỳ chọn)."""

    SRC = ["scene.tsx", "meta.json", "lines.json", "audio.json"]
    OPTIONAL = ["voice-profile.md"]  # KHÔNG BAO GIỜ chứa API key

    def __init__(self, slug):
        self.slug = slug
        self.dir = VIDEOS / slug
        if not (self.dir / "scene.tsx").exists():
            die(f"không thấy {self.dir}/scene.tsx — chạy `build.py new {slug}` hoặc `restore` trước.")
        self.build = self.dir / "build"
        self.build.mkdir(exist_ok=True)
        self.meta = read_json(self.dir / "meta.json")
        self.lines = read_json(self.dir / "lines.json")
        self.audio = read_json(self.dir / "audio.json")
        for ln in self.lines:
            if not re.fullmatch(r"[A-Za-z0-9_]+", ln["name"]):
                die(f"tên câu '{ln['name']}' chỉ được gồm chữ không dấu, số và _ (để dùng trong neo thời gian).")

    @property
    def fps(self):
        return self.meta["fps"]

    @property
    def name(self):
        return safe_name(self.meta["id"])

    @property
    def final_mp4(self):
        return self.dir / f"{self.name}.mp4"

    @property
    def source_zip(self):
        return self.dir / f"{self.name}-source.zip"

    @property
    def timeline_path(self):
        return self.build / "timeline.json"

    def timeline(self):
        if not self.timeline_path.exists():
            die("chưa có timeline — chạy bước `voice` trước (hoặc `all`).")
        return read_json(self.timeline_path)

    # --- stamps: lưu khoá cache từng bước ---
    def _stamps(self):
        p = self.build / "stamps.json"
        return json.loads(p.read_text()) if p.exists() else {}

    def stamp(self, key, default=None):
        return self._stamps().get(key, default)

    def set_stamp(self, key, value):
        s = self._stamps()
        s[key] = value
        (self.build / "stamps.json").write_text(json.dumps(s, indent=1))
