import React from "react";
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from "remotion";
import {DoodleCanvas, Draw, FONT_HAND, INK, PALETTE as C, Star, clamp, fade, popIn, sketch} from "./doodle-kit";
import {TL} from "./timeline";
import * as SceneMod from "./video/scene";

// scene.tsx có thể xuất `CoverArt` (hình minh hoạ vẽ ở nửa dưới ảnh bìa, vùng y 700..1000 của 720x1280).
const CoverArt: React.FC | undefined = (SceneMod as any).CoverArt;

// Ảnh bìa mở đầu (hook). Dữ liệu từ meta.json → cover {hook, sub} qua timeline.json.
// "**từ**" trong hook = tô màu nhấn. Xuống dòng bằng \n, nếu không có sẽ tự ngắt dòng.
const wrap = (text: string, max: number): string[] => {
  if (text.includes("\n")) return text.split("\n");
  const out: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    const next = `${cur} ${w}`.trim();
    if (cur && next.replace(/\*/g, "").length > max) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
};

export const CoverCard: React.FC = () => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cv = TL.cover!;
  const portrait = height > width;
  const lines = wrap(cv.hook, portrait ? 13 : 26);
  const longest = Math.max(...lines.map((l) => l.replace(/\*/g, "").length));
  const size = Math.min(portrait ? 128 : 110, ((width - 120) / (longest * 0.52)));
  const lh = size * 1.18;
  const top = height * (portrait ? 0.32 : 0.42) - ((lines.length - 1) * lh) / 2;
  const lastW = lines[lines.length - 1].replace(/\*/g, "").length * size * 0.5;
  const uy = top + (lines.length - 1) * lh + size * 0.28;
  const subSize = size * 0.42;
  const sub = cv.sub;
  const subW = sub ? sub.length * subSize * 0.52 + 56 : 0;
  const subY = uy + size * 1.0;
  return (
    <AbsoluteFill style={{opacity: fade(f, TL.coverFrames, TL.coverFrames + 8, 1, 0)}}>
      <DoodleCanvas captions={false}>
        <Star x={width * 0.14} y={height * 0.17} s={0.7 * popIn(f, 4)} rot={f * 1.5} />
        <Star x={width * 0.87} y={height * 0.12} s={0.5 * popIn(f, 10)} rot={-f * 1.5} />
        <Star x={width * 0.8} y={height * 0.7} s={0.45 * popIn(f, 16)} rot={f * 2} />
        {lines.map((ln, i) => {
          const parts = ln.split("**");
          const s = popIn(f, 2 + i * 6, 12);
          return (
            <g key={i} transform={`translate(${width / 2} ${top + i * lh}) scale(${s})`}>
              <text
                textAnchor="middle"
                fontFamily={FONT_HAND}
                fontSize={size}
                strokeLinejoin="round"
                paintOrder="stroke"
                stroke={INK}
                strokeWidth={size * 0.03}
              >
                {parts.map((p, j) => (
                  <tspan key={j} fill={j % 2 ? "#e63946" : INK}>
                    {p}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
        <Draw
          d={`M${width / 2 - lastW / 2} ${uy} Q${width / 2} ${uy + 16} ${width / 2 + lastW / 2} ${uy - 4}`}
          start={2 + lines.length * 6 + 4}
          dur={14}
          stroke="#e63946"
          width={9}
        />
        {CoverArt ? <CoverArt /> : null}
        {sub ? (
          <g transform={`translate(${width / 2} ${subY}) rotate(-2) scale(${popIn(f, 2 + lines.length * 6 + 14, 12)})`}>
            <path
              d={sketch(`M${-subW / 2} ${-subSize * 0.95} L${subW / 2} ${-subSize * 0.95} L${subW / 2} ${subSize * 0.4} L${-subW / 2} ${subSize * 0.4} Z`, 1.2)}
              fill={C.yellow}
              stroke={INK}
              strokeWidth={5}
              strokeLinejoin="round"
            />
            <text textAnchor="middle" fontFamily={FONT_HAND} fontSize={subSize} fill={INK}>
              {sub}
            </text>
          </g>
        ) : null}
      </DoodleCanvas>
    </AbsoluteFill>
  );
};
