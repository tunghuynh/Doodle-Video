import timeline from "./video/timeline.json";

/** Dữ liệu timeline do build.py tạo từ lines.json (thời điểm từng câu thoại, phụ đề, độ dài). */
export const TL = timeline as {
  fps: number;
  durationInFrames: number;
  lines: Record<string, {start: number; end: number}>;
  captions: {startFrame: number; endFrame: number; text: string}[];
  captionY: number;
  coverFrames: number;
  cover?: {hook: string; sub?: string};
};

/**
 * Khung hình (tuyệt đối) gắn với một câu thoại.
 *   lineFrame("v2")            → lúc câu v2 bắt đầu
 *   lineFrame("v2", -0.15)     → sớm hơn 0.15 giây
 *   lineFrame("v2", 0, "end")  → lúc câu v2 kết thúc
 * Dùng làm `from` của <Sequence layout="none"> để cảnh tự khớp giọng đọc.
 */
/** Trả về khung của scene (đã trừ phần cover mở đầu), dùng làm `from` trong scene.tsx. */
export const lineFrame = (id: string, offsetSec = 0, edge: "start" | "end" = "start"): number => {
  const l = TL.lines[id];
  if (!l) throw new Error(`lineFrame: không có câu "${id}" trong lines.json (có: ${Object.keys(TL.lines).join(", ")})`);
  return Math.max(0, Math.round((l[edge] + offsetSec) * TL.fps) - TL.coverFrames);
};
