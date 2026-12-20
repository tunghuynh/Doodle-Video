#!/bin/bash
# So sánh 4 engine giọng với cùng lời thoại có tag cảm xúc. Mỗi engine dựng từ đầu (xoá build/), đo tổng thời gian.
# Dùng: bash run_compare.sh [engine ...]   (mặc định: gemini edge zerotts vieneu). Cần GEMINI_API_KEY cho gemini.
set -u
D="$(cd "$(dirname "$0")" && pwd)"; SK="$D/../.."
export DOODLE_HOME="${DOODLE_HOME:-/home/claude/.doodle}"
ENGINES=("$@"); [ ${#ENGINES[@]} -eq 0 ] && ENGINES=(gemini edge zerotts vieneu)
declare -A V=(
 [gemini]='{"engine":"gemini","fallback":false,"gemini":{"model":"gemini-3.8-flash-tts","prompt_mode":"metadata","voice":"Orus","style":"giọng nam miền Bắc Việt Nam (Hà Nội), phát âm chuẩn, ấm áp, rõ ràng, tự tin, tự nhiên"}}'
 [edge]='{"engine":"edge","fallback":false,"name":"vi-VN-NamMinhNeural"}'
 [zerotts]='{"engine":"zerotts","fallback":false,"voice":"quangminh"}'
 [vieneu]='{"engine":"vieneu","fallback":false,"voice":"hai_dang"}')
for e in "${ENGINES[@]}"; do
  slug="tag_$e"; dir="/home/claude/videos/$slug"
  python3 "$SK/scripts/build.py" new "$slug" >/dev/null 2>&1
  cp "$D/scene.tsx" "$D/audio.json" "$D/lines.json" "$dir/"
  VOICE="${V[$e]}" SLUG="$slug" python3 - "$dir" <<'PY'
import json, os, sys
d = sys.argv[1]
m = json.load(open(f"{d}/meta.json"))
m["id"] = os.environ["SLUG"]; m["title"] = "Quantum computer là gì"
m["voice"] = json.loads(os.environ["VOICE"])
m["cover"] = {"hook": "**Quantum** computer là gì?", "sub": "Xem là hiểu"}
json.dump(m, open(f"{d}/meta.json", "w"), ensure_ascii=False, indent=1)
PY
  rm -rf "$dir/build"
  s=$(date +%s.%N)
  python3 "$SK/scripts/build.py" all "$slug" > "/tmp/log_$e.txt" 2>&1; rc=$?
  t=$(echo "$(date +%s.%N) - $s" | bc)
  echo "=== $e rc=$rc total=${t}s"
  grep -E "CẢNH BÁO|QA cục bộ|^• (voice|render|timeline):|lỗi" "/tmp/log_$e.txt"
done
