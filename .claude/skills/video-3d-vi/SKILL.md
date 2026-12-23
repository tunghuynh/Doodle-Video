---
name: video-3d-vi
description: Làm video hoạt hình 3D dọc 9:16 bằng Remotion + Three.js (nhân vật có khớp, camera di chuyển, bóng đổ), kèm thẻ chữ viết tay, nhạc, SFX, giọng đọc tiếng Việt (tuỳ chọn) và watermark. Chỉ dùng khi người dùng muốn video 3D / hoạt hình 3D. Video doodle 2D thì dùng skill doodle-video-vi.
---

# Video hoạt hình 3D

Skill độc lập với `doodle-video-vi`: **không sửa, không gọi chéo** skill kia. Mọi thứ chạy qua `python3 <skill>/scripts/build.py`.
Mỗi video ở `/home/claude/videos3d/<slug>/`; bộ công cụ cài ở `/home/claude/.video3d` (đổi bằng `VIDEO3D_HOME`, `VIDEO3D_VIDEOS`).

## Quy trình
1. `build.py new <slug>` → chép mẫu `examples/explainer`. Sửa 4 file: `scene.tsx`, `meta.json`, `lines.json`, `audio.json`.
2. `build.py still <slug> F1 F2 …` rồi Read ảnh trong `build/`. Sửa xong mới render (render 3D chậm: video 30 s ở 1080x1920 mất khoảng 5–10 phút, nên chạy nền).
3. `build.py all <slug> --final`. Giao mp4, ảnh bìa và zip mã nguồn.

## Mẫu có sẵn (lấy đúng phần cần, không viết lại từ đầu)
| Mẫu | Dùng cho |
|---|---|
| `examples/explainer` | **mặc định**: nội dung phân tích, người lớn nghiêm túc, thẻ số liệu, không lời |
| `examples/chip3d` | truyện kể có giọng: bé gái chibi, hamster, phòng ngủ, ngày/đêm |
| `examples/cuuho` | hoạt hình thiếu nhi: cún, mèo, chuyển động co giãn, nhép miệng theo giọng |

## Luật
- **Nhân vật mặc định là người lớn, dáng nghiêm túc, cử chỉ điềm đạm.** Chỉ dùng nhân vật thú hoặc chibi khi người dùng yêu cầu rõ kiểu trẻ con.
- Chuyển động mềm: nội suy có easing, thở, chớp mắt, đi có nhịp chân; camera di chuyển. Mọi giá trị tính từ `useCurrentFrame()` (không `useFrame`).
- `ThreeCanvas` đặt trong `<foreignObject>`; `still`/`render` tự bật `--gl=swangle`.
- Chỉ tạo nhân vật tự thiết kế, không vẽ lại nhân vật có bản quyền.
- Số liệu, mốc giờ trong video phân tích: nói rõ cái nào đã kiểm chứng; suy đoán thì ghi là suy đoán trên hình.
- Ảnh bìa hook, watermark, chữ viết tay: giữ như mặc định của kit (xem `references/scene-api.md`).
- **Mọi dòng "⚠ CẢNH BÁO" phải báo người dùng.** API key Gemini chỉ ở `GEMINI_API_KEY` hoặc `config/tts.local.json`.

## Giọng đọc
- Không lời: `lines.json` = `[]`, đặt `durationInFrames` bằng số khung và neo SFX bằng giây.
- Có lời: `edge` (mặc định) | `zerotts` | `gemini` | `vieneu`; chi tiết trong `references/voice-audio.md`.
- VieNeu: `meta.voice = {"engine":"vieneu","name":"Ngọc Linh","pitch":1.12,"temperature":0.75}`; chạy venv riêng, tải model từ huggingface.co. Mỗi câu có thể thêm `"say"` (bản để đọc), `"voice"`, `"pitch"`, `"tempo"`. Không có giọng trẻ con sẵn; `pitch` quá 1.12 dễ méo chữ. Phiên âm lại để soát trước khi giao.
