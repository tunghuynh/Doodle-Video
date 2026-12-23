# Dựng hình: scene.tsx, timeline, SFX

Ví dụ hoàn chỉnh: `examples/house/` (3 phần Title/House/Finale neo vào v1/v2/v3).

## Thư viện `../doodle-kit`
| Tên | Dùng để |
|---|---|
| `DoodleCanvas` | Bọc toàn cảnh: nền giấy chấm, phụ đề, **watermark** (không còn filter rung) |
| `Draw {d,start,dur,fill?,width?,stroke?}` | Vẽ dần path từ khung `start` kéo dài `dur`; `fill` tô lệch 7px |
| `Heart`, `Star`, `Smiley` | `{x,y,s}` (+ `color/op`, `rot/fill`) |
| `circle(cx,cy,r)` | path tròn cho `Draw` |
| `sketch(d, amp=1.5)` | biến path thẳng thành nét tay tĩnh; `Draw`, `Heart`, `Star`, `Smiley` tự dùng. Chỉ gọi tay khi tự vẽ `<path>`/`<rect>`: `<path d={sketch("M0 0 L100 0")}/>` |
| `popIn(f,start,dur)`, `fade(f,a,b,from?,to?)` | scale nảy 0→1; nội suy có kẹp |
| `HandText`, `FONT_HAND` | chữ viết tay có dấu tiếng Việt |
| `PALETTE`, `INK`, `PAPER`, `clamp` | màu pastel, mực, nền, tuỳ chọn interpolate |

`../timeline` xuất `lineFrame(id, offsetSec=0, "start"|"end")` và `TL` (dữ liệu timeline). `remotion` cung cấp `useCurrentFrame`, `useVideoConfig`, `interpolate`, `Easing`, `Sequence`.

## Cảnh neo vào giọng (cách làm chuẩn)
```tsx
const a = lineFrame("v2", -0.15), b = lineFrame("v3", -0.15);
<DoodleCanvas>
  <Sequence layout="none" from={0} durationInFrames={a + 12}><Title/></Sequence>
  <Sequence layout="none" from={a} durationInFrames={b - a + 6}><House/></Sequence>
  <Sequence layout="none" from={b} durationInFrames={end - b}><Finale/></Sequence>
</DoodleCanvas>
```
- Trong `<Sequence>`, `useCurrentFrame()` là khung **cục bộ** (0 = lúc phần bắt đầu); `useVideoConfig().durationInFrames` là độ dài phần đó (dùng cho fade-out).
- Luôn `layout="none"` (Sequence mặc định bọc div, làm hỏng SVG). Chồng nhau ~12 khung để chuyển cảnh mềm.
- Phần cần vẽ dài hơn câu thoại → thêm `"pad"` (giây) vào câu trong `lines.json`; đừng kéo `from` tuỳ tiện.
- Thời lượng cảnh = thời lượng giọng thật: nếu giọng đổi, cảnh tự co giãn. `still` trước khi có giọng dùng ước lượng (~0.4 s/từ + 0.4).

## Công thức
- **Nét tay**: mọi nét đi qua `sketch()` (lệch ngang ~1.5px bằng sóng chậm, quyết định theo nội dung path nên mọi khung hình giống hệt nhau, không nhấp nháy). Tuyệt đối không thêm lại `feTurbulence`/filter đổi seed theo khung. Path phải dùng `M` hoa cho mỗi nét con. Tránh `<rect>`/`<line>` trần: đổi sang path + `sketch`.
- Bố cục dọc: xếp khối từ trên xuống, mỗi khối ≤ 600 px; vẽ ở toạ độ gốc rồi `<g transform="translate(dx dy)">`.
- Nét: `width` 6 chi tiết, 7–8 đường lượn, 12–14 chữ lớn. Mỗi `Draw` 8–24 khung; chi tiết nhỏ nối nhau cách 2–6 khung.
- Chuyển động: nảy `Math.abs(Math.sin(t*0.22))*110`; bay lên `y - t*3.2` kèm fade; xoay `rot={f*3}`.
- Chữ trong hình: dùng `<HandText x y size rot>Lời…</HandText>` (font viết tay **Pangolin**, đủ dấu tiếng Việt, đóng gói sẵn, không cần mạng). Phụ đề cũng dùng font này (`FONT_HAND`). Đừng dùng Comic Relief/DM Sans (thiếu dấu Việt); font khác phải kiểm tra bằng `still`.

## Ảnh bìa
Xem SKILL.md. `CoverArt` vẽ trong khung SVG 720x1280, cùng bộ `Draw/Star/…`; nằm dưới nhãn phụ nên đặt hình ở y≈470–1000. Giây `"at"` dạng số là giây toàn video (gồm bìa); nên dùng neo `"v1+0.4"`.

## audio.json
```json
{ "bpm": 112, "music_gain": 0.55, "melody_from_step": 4,
  "sfx": [{"type": "pop", "at": "v1+0.4", "gain": 0.5}] }
```
- `at`: giây (số) hoặc neo `"v2"`, `"v2+0.3"`, `"v2.end-0.7"`. Giọng lấy từ timeline, không khai báo ở đây.
- SFX: `pop` (f0,f1,d) vật xuất hiện; `sparkle` xong một nhóm; `boing` chạm đất; `scratch` (d) đang vẽ; `whoosh` (d) vật bay. Gain gợi ý: scratch 0.08–0.1, sparkle 0.3, pop 0.5–0.6, boing 0.35.
- Nhạc tổng hợp vòng C–Am–F–G, tự nhỏ khi có giọng, fade-out cuối. Đầu ra chuẩn hoá ~-16 LUFS, đỉnh ≤ -1.5 dBTP.

## meta.json
`id`, `cover` `{hook, sub?, seconds?}`, `title`, `width`, `height`, `fps`, `durationInFrames` (số hoặc `"auto"`), `voice` (xem voice-audio.md), `captions` `{enabled, maxChars (22 dọc), y (0.78)}`, `timing` `{lead 0.3, gap 0.35, tail 0.9}` (giây: trước câu đầu, giữa các câu, sau câu cuối).
