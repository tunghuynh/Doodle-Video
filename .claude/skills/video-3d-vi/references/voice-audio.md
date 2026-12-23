# Giọng đọc, key, mạng, QA

## Chọn engine
`meta.json` → `"voice": {"engine": "edge"|"zerotts"|"gemini", …}` hoặc `build.py all <slug> --engine gemini` (một lần). Mặc định và các giá trị ghi trong `config/voice.json`; `meta.voice` chỉ cần ghi phần khác mặc định.

| Engine | Ghi chú | Tên miền cần cho phép (claude.ai > Settings > Capabilities) |
|---|---|---|
| `edge` (mặc định) | miễn phí, không key. `name`: `vi-VN-NamMinhNeural` nam / `vi-VN-HoaiMyNeural` nữ; `rate` "-10%"/"+10%"; `pitch` "-5Hz". Không chính thức, có thể hỏng | `speech.platform.bing.com` |
| `gemini` | cần key. `model`, `voice` (Orus…), `prompt_mode`, `style` | `generativelanguage.googleapis.com` |
| `zerotts` | offline, CPU, tiếng Việt (MIT). `voice`: nữ `maichi` `baotrang` `kimoanh` `hamy`, nam `giahuy` `huuduc` `quangminh` `tiendat`; `cfg_scale` 1.0. Chậm ~4x thời gian thực (2 lõi); model ~1 GB tải một lần mỗi chat (`snapshot_download` vào `models/zerotts`). Tự chuẩn hoá số/ngày; câu >200 ký tự được cắt đoạn | `huggingface.co`, `hf.co`, `*.hf.co` |

Chuỗi dự phòng gemini → edge → zerotts (zerotts → edge) kèm "⚠ CẢNH BÁO"; `"fallback": false` để dừng thay vì đổi giọng. Mọi câu được cắt lặng đầu/cuối; cache theo từng câu (đổi một câu chỉ tạo lại câu đó, đổi giọng/cấu hình tạo lại tất cả).

## Gemini TTS
- `prompt_mode: "profile"` (mặc định): mẫu `config/gemini-profile.md` (AUDIO PROFILE / THE SCENE / DIRECTOR'S NOTES / TRANSCRIPT, `{text}` = lời từng câu); voice qua `prebuiltVoiceConfig.voiceName`. Profile riêng cho một video: `voice-profile.md` cạnh `scene.tsx` (được đóng gói vào zip).
- `prompt_mode: "metadata"`: `text` chỉ là lời, phong cách ở `speech_metadata.style`, `voiceConfig.voice`. Google khuyên cho model `gemini-3.8-*`; model cũ (`gemini-3.1-flash-tts-preview`, mặc định hiện tại) dùng `profile`.
- Mỗi câu một lần gọi (thử lại 429/5xx). Nhận WAV có header lẫn PCM L16 thô. Ngữ điệu giữa các câu có thể hơi khác nhau.
- Đã kiểm thử với API thật và server giả (profile/metadata, 429, thiếu key, key sai, phản hồi không có audio).

## API key (bí mật)
Thứ tự đọc: biến môi trường `GEMINI_API_KEY` / `GOOGLE_API_KEY`, rồi `config/tts.local.json` `{"gemini_api_key": "…"}` (giá trị `PASTE_YOUR_KEY_HERE` = chưa có). File này không bao giờ vào `source.zip`, không in ra log; lỗi API được che key. Người dùng tự điền; **lưu lại skill từ gói mới sẽ đặt lại file này về chỗ trống** nên phải điền lại. Thiếu key → báo cách thêm, đừng bảo dán vào chat.

## Viết lời cho dễ đọc
Câu ngắn, có dấu câu; số viết bằng chữ; tránh tiếng Anh/viết tắt; mỗi câu một `name` chỉ gồm chữ không dấu, số, `_`. Lời thật dài hơn thì cảnh tự dài theo (`durationInFrames: "auto"`).

## QA
`all` luôn chạy kiểm tra cục bộ: kích thước dọc, độ dài hình = tiếng = timeline, độ ồn (-19…-13 LUFS), đỉnh < -0.5 dBFS, không có quãng lặng ≥ 2 s. `--qa` (hoặc `build.py qa <slug>`) thêm bước Gemini (`gemini-3.5-transcribe`, dự phòng `gemini-3.8-flash`) nghe lại video và so với `lines.json` (ngưỡng giống 88%); lệch thì thử đổi engine/giọng hoặc viết lại câu khó đọc. Không có key/mạng thì bước này tự bỏ qua, không phải lỗi.

## Mạng và sự cố
- Mặc định sandbox chỉ cho GitHub, npm, PyPI. Thêm tên miền ở Settings có hiệu lực ngay trong phiên. Không dò host, không tắt kiểm tra TLS, không bỏ `HTTPS_PROXY`.
- edge-tts (aiohttp) bỏ qua proxy env: code đã truyền `proxy=$HTTPS_PROXY`; chạy lệnh `edge-tts` trần sẽ lỗi DNS.
- Không dùng `sherpa_onnx` để phiên âm (lỗi "no frontend").
- zerotts: `tokenizers` phải <1.0 (code tự hạ); model phải nằm trong thư mục thật (không symlink của cache HF) nên dùng `local_dir`.
- Môi trường đám mây Claude Code: dán `references/cloud-setup.sh` vào ô "Script thiết lập" để cài sẵn zerotts + model (cache ~2 ngày; chỉ áp dụng cho phiên Code, chưa kiểm chứng với chat thường).
