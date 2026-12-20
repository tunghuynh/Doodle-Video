"""Ứng dụng khách mỏng cho Gemini API (generateContent) — dùng chung cho TTS và QA.

API key chỉ đọc từ biến môi trường GEMINI_API_KEY / GOOGLE_API_KEY hoặc config/tts.local.json.
Key không bao giờ được in ra, ghi vào file khác hay đưa vào thông báo lỗi.
Cần cho phép tên miền generativelanguage.googleapis.com ở claude.ai > Settings > Capabilities.
"""
import json
import os
import time
import urllib.error
import urllib.request

from .core import CONFIG, read_json

BASE_URL = "https://generativelanguage.googleapis.com/v1beta"


class ApiError(Exception):
    """kind: "nokey" | "network" | "api" """

    def __init__(self, kind, msg):
        super().__init__(msg)
        self.kind = kind


def load_key():
    for var in ("GEMINI_API_KEY", "GOOGLE_API_KEY"):
        k = os.environ.get(var, "").strip()
        if k:
            return k
    p = CONFIG / "tts.local.json"
    if p.exists():
        try:
            k = str(read_json(p).get("gemini_api_key", "")).strip()
        except (ValueError, OSError):
            k = ""
        if k and not k.upper().startswith("PASTE"):
            return k
    return ""


def _scrub(msg, key):
    return str(msg).replace(key, "***") if key else str(msg)


def generate(model, body, timeout=180):
    """POST models/{model}:generateContent. Thử lại khi 429/5xx. Ném ApiError."""
    key = load_key()
    if not key:
        raise ApiError("nokey", "thiếu API key (GEMINI_API_KEY hoặc config/tts.local.json)")
    base = os.environ.get("GEMINI_BASE_URL", BASE_URL)
    req = urllib.request.Request(
        f"{base}/models/{model}:generateContent", data=json.dumps(body).encode("utf-8"), method="POST",
        headers={"Content-Type": "application/json", "x-goog-api-key": key})
    last = ("api", "")
    for wait in (0, 2, 6, 15):
        if wait:
            time.sleep(wait)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:  # tôn trọng HTTPS_PROXY / SSL_CERT_FILE
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            try:
                detail = json.loads(e.read().decode("utf-8")).get("error", {}).get("message", "")
            except Exception:  # noqa: BLE001
                detail = ""
            last = ("api", f"HTTP {e.code} {_scrub(detail, key)[:300]}")
            if e.code not in (429, 500, 502, 503, 504):
                break
        except (urllib.error.URLError, TimeoutError) as e:
            reason = _scrub(e, key)
            last = ("network" if "Tunnel connection failed" in reason or "403" in reason else "api", reason[:300])
            if last[0] == "network":
                break
    raise ApiError(*last)
