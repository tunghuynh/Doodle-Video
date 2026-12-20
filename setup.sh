#!/bin/bash
# Script thiết lập môi trường đám mây Claude Code (dán vào ô "Script thiết lập").
# Chạy một lần rồi được lưu cache ~2 ngày. Phải xong < ~5 phút.
# Mạng "Tuỳ chỉnh" cần: speech.platform.bing.com, generativelanguage.googleapis.com
# (+ huggingface.co, hf.co, *.hf.co nếu dùng zerotts). Đặt biến: DOODLE_HOME=/opt/doodle, GEMINI_API_KEY=…
export DOODLE_HOME="${DOODLE_HOME:-/opt/doodle}"
B=$(find /workspace /home /root /mnt /opt -maxdepth 6 -path '*/.claude/skills/doodle-video-vi/scripts/build.py' 2>/dev/null | head -1)
[ -z "$B" ] && { echo "không thấy skill doodle-video-vi"; exit 0; }
command -v google-chrome >/dev/null || command -v chromium >/dev/null || (apt-get install -y -qq chromium >/dev/null 2>&1 || true)
python3 "$B" prep ${WITH_ZEROTTS:+--zerotts} || true
exit 0
