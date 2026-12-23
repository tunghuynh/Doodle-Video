import React from "react";
import {AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig} from "remotion";
import {TL} from "./timeline";
import {FONT_HAND} from "./fonts";
export {FONT_HAND};

// ===== Hằng số =====
export const INK = "#2b2b3a";
export const PAPER = "#fbf6e9";
export const WATERMARK = "tunghuynh.net";
export const PALETTE = {
  yellow: "#ffd93d",
  pink: "#ff8fab",
  blue: "#8ecae6",
  skyBlue: "#4895ef",
  green: "#9bd47a",
  orange: "#ffd6a5",
  red: "#e63946",
  salmon: "#ff8f8f",
  cloud: "#cfe8ff",
  sun: "#f4a100",
};
export const clamp = {extrapolateLeft: "clamp", extrapolateRight: "clamp"} as const;

// ===== Hàm tiện ích =====
/** Đường tròn dưới dạng path (để dùng với <Draw>). */
export const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** Scale 0→1 có nảy (pop-in). */
export const popIn = (frame: number, start: number, dur = 12) =>
  interpolate(frame, [start, start + dur], [0, 1], {...clamp, easing: Easing.out(Easing.back(2))});

/** Nội suy tuyến tính có kẹp, mặc định opacity 0→1. */
export const fade = (frame: number, a: number, b: number, from = 0, to = 1) =>
  interpolate(frame, [a, b], [from, to], clamp);

// ===== Nét tay (tĩnh, không nhấp nháy) =====
const hash = (str: string) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
};

/**
 * Biến path "thẳng" thành nét vẽ tay: lấy mẫu dọc path rồi lệch ngang bằng sóng chậm
 * (biên độ ~2px, tuần hoàn nên path kín vẫn khép). Quyết định theo nội dung path → cùng path luôn ra
 * cùng nét, mọi khung hình giống nhau (không rung/nhấp nháy). amp=0 để tắt.
 */
const sketchCache = new Map<string, string>();
export const sketch = (d: string, amp = 1.5): string => {
  if (typeof document === "undefined" || amp <= 0) return d;
  const key = `${amp}|${d}`;
  const hit = sketchCache.get(key);
  if (hit) return hit;
  const out: string[] = [];
  for (const sub of d.split(/(?=M)/).filter((x) => x.trim())) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.setAttribute("d", sub);
    const L = el.getTotalLength();
    if (!isFinite(L) || L < 4) {
      out.push(sub);
      continue;
    }
    const closed = /[zZ]\s*$/.test(sub.trim());
    const n = Math.max(3, Math.round(L / 12));
    const r1 = hash(sub), r2 = hash(sub + "#");
    const c1 = Math.max(1, Math.round(L / 110)), c2 = Math.max(1, Math.round(L / 55));
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, len = t * L;
      const a = el.getPointAtLength(Math.max(0, len - 1)), b = el.getPointAtLength(Math.min(L, len + 1));
      const q = el.getPointAtLength(len);
      const dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1;
      const taper = closed ? 1 : Math.min(1, Math.min(len, L - len) / 8 + 0.35); // đầu/cuối nét nhẹ hơn
      const o = amp * taper * (Math.sin(2 * Math.PI * (c1 * t + r1)) + 0.3 * Math.sin(2 * Math.PI * (c2 * t + r2)));
      pts.push([q.x - (dy / m) * o, q.y + (dx / m) * o]);
    }
    if (closed) pts[pts.length - 1] = pts[0];
    // Catmull-Rom → Bezier
    let dd = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const f = (v: number) => v.toFixed(1);
      dd += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(
        p2[1] - (p3[1] - p1[1]) / 6
      )} ${f(p2[0])} ${f(p2[1])}`;
    }
    out.push(dd + (closed ? " Z" : ""));
  }
  const res = out.join(" ");
  sketchCache.set(key, res);
  return res;
};

// ===== Khối dựng =====
/** Vẽ dần một path: nét mực + màu tô lệch 7px như bút màu. */
export const Draw: React.FC<{
  d: string;
  start: number;
  dur: number;
  fill?: string;
  width?: number;
  stroke?: string;
}> = ({d: dRaw, start, dur, fill, width = 6, stroke = INK}) => {
  const frame = useCurrentFrame();
  const d = React.useMemo(() => sketch(dRaw), [dRaw]);
  const p = interpolate(frame, [start, start + dur], [0, 1], {...clamp, easing: Easing.out(Easing.quad)});
  const fillOp = interpolate(frame, [start + dur * 0.8, start + dur + 8], [0, 1], clamp);
  if (p <= 0) return null;
  return (
    <g>
      {fill ? <path d={d} fill={fill} opacity={fillOp} transform="translate(7 7)" /> : null}
      <path
        d={d}
        pathLength={1}
        strokeDasharray="1 1"
        strokeDashoffset={1 - p}
        fill="none"
        stroke={stroke}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
};

export const Heart: React.FC<{x: number; y: number; s?: number; color?: string; op?: number}> = ({
  x,
  y,
  s = 1,
  color = PALETTE.pink,
  op = 1,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} opacity={op}>
    <path
      d={sketch("M0 0 C-22 -28 -56 2 0 44 C56 2 22 -28 0 0 Z", 1.2)}
      fill={color}
      stroke={INK}
      strokeWidth={5}
      strokeLinejoin="round"
      transform="translate(0 -20)"
    />
  </g>
);

export const Star: React.FC<{x: number; y: number; s?: number; rot?: number; fill?: string}> = ({
  x,
  y,
  s = 1,
  rot = 0,
  fill = PALETTE.yellow,
}) => (
  <g transform={`translate(${x} ${y}) scale(${s}) rotate(${rot})`}>
    <path
      d={sketch("M0 -70 L20 -22 L70 -18 L32 14 L44 64 L0 38 L-44 64 L-32 14 L-70 -18 L-20 -22 Z", 1.6)}
      fill={fill}
      stroke={INK}
      strokeWidth={6}
      strokeLinejoin="round"
    />
  </g>
);

export const Smiley: React.FC<{x: number; y: number; s?: number}> = ({x, y, s = 1}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d={sketch(circle(0, 0, 44), 1.2)} fill="#ffe66d" stroke={INK} strokeWidth={6} />
    <circle cx={-15} cy={-8} r={5} fill={INK} />
    <circle cx={15} cy={-8} r={5} fill={INK} />
    <path d={sketch("M-20 10 Q0 32 20 10", 0.6)} fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
  </g>
);

/** Watermark cố định ở dưới cùng. DoodleCanvas tự thêm; không cần gọi trực tiếp. */
export const Watermark: React.FC<{text?: string; fill?: string}> = ({text = WATERMARK, fill = INK}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const op = interpolate(frame, [0, 15], [0, 0.6], clamp);
  return (
    <text
      x={width / 2}
      y={height - (height > width ? 44 : 28)}
      textAnchor="middle"
      fontFamily="'DM Sans', 'Helvetica Neue', Arial, sans-serif"
      fontSize={24}
      fontWeight={500}
      letterSpacing={2}
      fill={fill}
      opacity={op}
    >
      {text}
    </text>
  );
};

/** Phụ đề đốt vào hình, lấy từ timeline (do lines.json sinh ra). Tắt bằng meta.json → captions.enabled=false. */
export const Captions: React.FC = () => {
  const f = useCurrentFrame() + TL.coverFrames; // phụ đề lưu theo thời gian toàn video
  const {width, height} = useVideoConfig();
  const c = TL.captions.find((x) => f >= x.startFrame && f < x.endFrame);
  if (!c) return null;
  const op = interpolate(f, [c.startFrame, c.startFrame + 4], [0, 1], clamp);
  return (
    <text
      x={width / 2}
      y={height * TL.captionY}
      textAnchor="middle"
      fontFamily={FONT_HAND}
      fontSize={height > width ? 50 : 42}
      fill={INK}
      stroke={PAPER}
      strokeWidth={12}
      strokeLinejoin="round"
      paintOrder="stroke"
      opacity={op}
    >
      {c.text}
    </text>
  );
};

/**
 * Khung nền của mọi cảnh: giấy kem có chấm, nét vẽ tay tĩnh,
 * và watermark "tunghuynh.net" ở dưới cùng (ngoài filter nên không bị rung).
 * Chỉ truyền watermark={false} khi người dùng yêu cầu rõ ràng bỏ watermark.
 */
export const DoodleCanvas: React.FC<{
  children: React.ReactNode;
  watermark?: string | false;
  watermarkFill?: string;
  /** @deprecated đã bỏ hiệu ứng rung (gây nhấp nháy); nét tay do sketch() tạo, tĩnh. */
  wobble?: boolean;
  bg?: string;
  captions?: boolean;
}> = ({children, watermark = WATERMARK, watermarkFill = INK, bg = PAPER, captions = true}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  return (
    <AbsoluteFill style={{backgroundColor: bg}}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
                    <pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse">
            <circle cx="6" cy="6" r="2" fill="#e8dfc8" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="url(#dots)" />
        <g>{children}</g>
        {captions ? <Captions /> : null}
        {watermark === false ? null : <Watermark text={watermark} fill={watermarkFill} />}
      </svg>
    </AbsoluteFill>
  );
};

/** Chữ viết tay trong cảnh (đủ dấu tiếng Việt). Đặt trong DoodleCanvas. */
export const HandText: React.FC<{
  x: number;
  y: number;
  children: string;
  size?: number;
  fill?: string;
  anchor?: "start" | "middle" | "end";
  rot?: number;
  op?: number;
}> = ({x, y, children, size = 56, fill = INK, anchor = "middle", rot = 0, op = 1}) => (
  <text
    x={x}
    y={y}
    transform={`rotate(${rot} ${x} ${y})`}
    textAnchor={anchor}
    fontFamily={FONT_HAND}
    fontSize={size}
    fill={fill}
    stroke={fill}
    strokeWidth={size * 0.035}
    strokeLinejoin="round"
    opacity={op}
  >
    {children}
  </text>
);
