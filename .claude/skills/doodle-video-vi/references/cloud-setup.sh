#!/bin/bash
# Dán vào Claude Code > Môi trường đám mây > Script thiết lập.
# Mạng "Tuỳ chỉnh" cần cho phép: huggingface.co, hf.co, *.hf.co, generativelanguage.googleapis.com (và giữ miền mặc định).
# Key Gemini: KHÔNG ghi vào script; đặt biến môi trường GEMINI_API_KEY trong cài đặt môi trường.
export DOODLE_HOME="${DOODLE_HOME:-/home/claude/.doodle}"
mkdir -p "$DOODLE_HOME/models"
pip install --break-system-packages -q scipy numpy zerotts "tokenizers>=0.20,<1.0" edge-tts huggingface_hub || true
S="$(ls -d */.claude/skills/doodle-video-vi/scripts 2>/dev/null | head -1)"
[ -n "$S" ] && python3 "$S/build.py" prep --zerotts --vieneu || true
exit 0
