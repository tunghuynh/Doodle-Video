---
name: doodle-video-vi
description: Làm video doodle dọc 9:16 (TikTok, Reels, Facebook, Shorts) bằng Remotion, nét vẽ tay, nhạc nền, SFX, giọng đọc tiếng Việt, phụ đề và watermark tunghuynh.net. Dùng khi muốn tạo hoặc sửa video doodle/vẽ tay/có voice tiếng Việt.
---

# Video doodle + giọng Việt

Mọi thứ chạy qua **một CLI**: `S=<thư mục skill>/scripts`, `python3 $S/build.py …`. KHÔNG tự `npm init`, tự cài thư viện, tự viết pipeline hay đọc mã trong `kit/` và `scripts/doodle/`. Mỗi video ở `/home/claude/videos/<slug>/`; bộ công cụ cài một lần ở `/home/claude/.doodle`.

## Tạo video mới
1. `build.py new <slug>` → dự án mẫu. Chỉ sửa 4 file:
   - `lines.json`: lời thoại `[{"name":"v1","text":"…","pad":0.8}]` (`pad` = giây chờ thêm sau câu để cảnh kịp vẽ)
   - `scene.tsx`: hình; mỗi phần là `<Sequence layout="none" from={lineFrame("v2",-0.15)}>` neo vào câu thoại
   - `audio.json`: nhạc + SFX, `"at"` là giây hoặc neo `"v2+0.3"`
   - `meta.json`: `id`, giọng, phụ đề, **`cover`** (ảnh bìa hook); `"durationInFrames":"auto"` = độ dài tự tính theo giọng
2. `build.py still <slug> 60 135 225` rồi Read `build/still-*.png` để kiểm tra bố cục (chưa có giọng thì dùng thời lượng ước lượng). Sửa tới khi ổn.
3. `build.py all <slug> --final` (1080x1920). Thêm `--qa` để Gemini nghe lại và so với lời thoại (cần key). Ra `<id>.mp4` + `<id>-source.zip`.
4. SendUserFile **cả ba**: mp4, `<id>-cover.png` (thumbnail), zip mã nguồn. Ở đây: (mp4 và cover `render`, zip `attach`). Zip vài KB là thứ giúp sửa video ở chat khác.

API dựng hình, SFX, neo thời gian: `references/scene-api.md`. Giọng, key, mạng: `references/voice-audio.md`. Chỉ đọc khi cần.

## Ảnh bìa mở đầu (hook) — bắt buộc
Mọi video mở đầu bằng ảnh bìa thể hiện hook (câu gây tò mò/lợi ích trong ~2 giây đầu), không bắt đầu thẳng vào nội dung. Viết hook ngắn (≤ 7 từ), gợi câu hỏi hoặc con số; `**từ**` = tô đỏ.
- `meta.json`: `"cover": {"hook": "Tên lửa **bay** kiểu gì?", "sub": "Xem 7 giây là hiểu"}` (`seconds` mặc định 1.8).
- Thêm câu `{"name":"hook","text":"…"}` đầu `lines.json` để đọc ngay trên bìa; bìa tự kéo dài hết câu.
- Scene có thể `export const CoverArt` (hình minh hoạ nửa dưới bìa, y≈470–1000). Ảnh `<id>-cover.png` do `all`/`cover` tự xuất.
- Scene bắt đầu SAU bìa; `lineFrame()` đã trừ phần bìa, còn số `still` là khung toàn video (bìa chiếm khung đầu). Chỉ bỏ bìa khi người dùng nói rõ.

## Sửa / dọn
- Cùng chat: sửa file rồi `build.py all <slug>`; cache nên sửa lời/nhạc chỉ vài giây, sửa hình không tạo lại giọng.
- Chat mới: người dùng gửi `<id>-source.zip` → `build.py restore <zip>`. Xem danh sách: `build.py list`.
- `clean.py` xoá `build/` (giữ mã nguồn, mp4, zip); `--all [--keep a,b]` xoá cả video; `--deep` xoá luôn bộ công cụ; `--dry-run` chỉ liệt kê.
- Chạy riêng từng bước: `voice | timeline | mix | render | mux | cover | pack | qa`.

## Luật cố định (không hỏi lại)
- **Dọc 9:16**, 720x1280, 30 fps. Ngang chỉ khi người dùng nói rõ. Vùng an toàn x 60–620, y 160–1050; **phụ đề nằm y≈1000** nên nội dung chính để cao hơn.
- **Nét vẽ tay tĩnh, không rung**: `Draw` và nhân vật tự ngoằn nghèo nhẹ qua `sketch()`; không dùng filter nhiễu động (gây nhấp nháy).
- **Watermark "tunghuynh.net"** ở dưới cùng: `DoodleCanvas` tự thêm; chỉ `watermark={false}` khi người dùng nói rõ bỏ. Chữ và phụ đề dùng font viết tay Pangolin (đủ dấu Việt). Phụ đề bật mặc định (`meta.captions.enabled=false` để tắt).
- Giọng: `edge` (mặc định) | `zerotts` | `gemini` | `vieneu`; người dùng chọn tuỳ ý, đổi một lần bằng `--engine`. Lỗi thì tự rơi gemini → edge → zerotts (zerotts → edge). zerotts chạy offline trên CPU, chậm (~4x thời gian thực trên 2 lõi), model ~1 GB tải lại ở mỗi chat mới.
- **Mọi dòng "⚠ CẢNH BÁO" trong kết quả PHẢI báo người dùng** (đổi giọng dự phòng, giọng lệch lời, âm lượng…).
- **API key Gemini**: chỉ ở `GEMINI_API_KEY` hoặc `config/tts.local.json`. Không in ra, không ghi vào scene/zip/bộ nhớ/tin nhắn/lệnh hiển thị; không đòi người dùng dán key vào chat.
- Video ngắn 8–20 s; render đầy đủ một lần sau khi xem `still`. Tên file giao chỉ gồm chữ, số, khoảng trắng, `. _ -`.
- Chưa nghe/xem được gì thì nói rõ, không tuyên bố đã nghe thử.

## Cảnh 3D toon (Three.js)
Khi người dùng muốn hoạt hình 3D: xem `examples/chip3d/` (nhân vật chibi, phòng, camera di chuyển, viền nét tay). Dùng `ThreeCanvas` từ `@remotion/three` đặt trong `<foreignObject>`; mọi chuyển động tính từ `useCurrentFrame()` (không dùng `useFrame`). `still`/`render` tự bật `--gl=swangle`; render chậm hơn 2D (video ~25 s ở 1080x1920 mất khoảng 3–4 phút).

## Giọng VieNeu
`meta.voice = {"engine":"vieneu","name":"Ngọc Linh","pitch":1.12,"temperature":0.75}`; chạy offline trong venv riêng (`vieneu==3.9.0`, `tokenizers<1.0`), tải model từ huggingface.co. Không có giọng trẻ con sẵn: nâng `pitch` (quá ~1.12 dễ méo chữ). Mỗi câu trong `lines.json` có thể thêm `"say"` (bản để đọc, thêm dấu câu cho diễn cảm; phụ đề vẫn dùng `text`), `"pitch"`, `"tempo"`. Kết quả mỗi lần đọc hơi khác nhau: nghe/phiên âm lại trước khi giao.
