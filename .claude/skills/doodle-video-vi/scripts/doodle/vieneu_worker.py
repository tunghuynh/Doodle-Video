"""Chạy trong venv riêng của VieNeu: python vieneu_worker.py jobs.json
jobs.json: {"voice": "...", "temperature": 0.8, "items": [{"text": "...", "out": "a.wav"}]}"""
import json
import os
import sys
from pathlib import Path


def hardlink_hf_cache():
    """onnxruntime mới từ chối file dữ liệu là symlink trỏ ra ngoài thư mục model → đổi thành hardlink."""
    hub = Path(os.environ.get("HF_HOME", Path.home() / ".cache" / "huggingface")) / "hub"
    for f in hub.glob("models--*/snapshots/**/*"):
        if f.is_symlink() and f.exists():
            real = f.resolve()
            f.unlink()
            os.link(real, f)


def load():
    from vieneu import Vieneu
    for _ in range(3):  # mỗi model tải về có thể cần sửa symlink một lần
        try:
            hardlink_hf_cache()
            return Vieneu()
        except Exception as e:  # noqa: BLE001
            last = e
    raise last


jobs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
model = load()
for it in jobs["items"]:
    model.save(model.infer(it["text"], voice=it.get("voice", jobs["voice"]), temperature=jobs["temperature"]), it["out"])
    print("xong", it["out"], flush=True)
