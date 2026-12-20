#!/bin/bash
# Dán vào Claude Code > Môi trường đám mây > Script thiết lập.
# Cần mạng "Tuỳ chỉnh" cho phép: huggingface.co, hf.co, *.hf.co (và giữ miền mặc định).
export DOODLE_HOME="${DOODLE_HOME:-/home/claude/.doodle}"
mkdir -p "$DOODLE_HOME/models"
pip install --break-system-packages -q zerotts "tokenizers>=0.20,<1.0" edge-tts || true
python3 - <<'PY' || true
import os
from huggingface_hub import snapshot_download
from zerotts.hub import DEFAULT_REPO_ID, DEFAULT_REVISION
d = os.path.join(os.environ["DOODLE_HOME"], "models", "zerotts")
snapshot_download(DEFAULT_REPO_ID, revision=DEFAULT_REVISION, local_dir=d)
PY
exit 0
