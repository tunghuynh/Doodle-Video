import React from "react";
import {interpolate, Sequence, useCurrentFrame, useVideoConfig} from "remotion";
import {Draw, DoodleCanvas, Heart, PALETTE as C, Smiley, Star, circle, clamp, fade, popIn} from "../doodle-kit";
import {lineFrame} from "../timeline";

// Cảnh mẫu 720x1280 (dọc 9:16). Vùng an toàn: x 60..620, y 160..1050; phụ đề nằm ở y≈1000 nên nội dung
// chính nằm cao hơn (khối nhà/mặt cười dịch lên 70px).
// Mỗi phần là một <Sequence layout="none"> neo vào câu thoại → đổi lời/giọng thì cảnh tự khớp.
// Trong Sequence, useCurrentFrame() là khung CỤC BỘ (0 = lúc phần đó bắt đầu).
const Fade: React.FC<{children: React.ReactNode; inFrames?: number; outFrames?: number}> = ({
  children,
  inFrames = 0,
  outFrames = 0,
}) => {
  const f = useCurrentFrame();
  const {durationInFrames: d} = useVideoConfig();
  const op = Math.min(inFrames ? fade(f, 0, inFrames) : 1, outFrames ? fade(f, d - outFrames, d, 1, 0) : 1);
  return <g opacity={op}>{children}</g>;
};

const Title: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Fade outFrames={12}>
        <g transform="translate(-140 200)">
          <Draw d="M300 200 L305 420" start={4} dur={14} width={14} />
          <Draw d="M305 312 Q375 292 440 306" start={16} dur={10} width={14} />
          <Draw d="M440 200 L445 420" start={24} dur={14} width={14} />
          <Draw d="M540 205 L545 420" start={34} dur={12} width={14} />
          <Draw d="M500 205 L585 200" start={44} dur={8} width={14} />
          <Draw d="M500 420 L585 425" start={50} dur={8} width={14} />
          <Draw d="M680 200 L684 352" start={58} dur={9} width={14} stroke={C.red} />
          <Draw d={circle(685, 410, 12)} start={66} dur={8} width={12} stroke={C.red} />
          <Draw d="M270 500 q40 -34 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0" start={52} dur={24} width={8} stroke={C.skyBlue} />
        </g>
        <Star x={360} y={860} s={popIn(f, 20, 14)} rot={f * 3} />
    </Fade>
  );
};

const House: React.FC = () => {
  const rays = Array.from({length: 8}, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    const p = (r: number) => `${(1050 + Math.cos(a) * r).toFixed(1)} ${(190 + Math.sin(a) * r).toFixed(1)}`;
    return `M${p(92)} L${p(128)}`;
  });
  return (
    <Fade inFrames={12}>
      <g transform="translate(0 -70)">
        <Draw d="M40 980 Q260 965 400 980 T680 975" start={4} dur={18} width={7} />

        <g transform="translate(-510 40)">
          <Draw d={circle(1050, 190, 66)} start={10} dur={16} fill={C.yellow} />
          {rays.map((r, i) => (
            <Draw key={i} d={r} start={108 + i * 2} dur={6} stroke={C.sun} />
          ))}
        </g>

        <g transform="translate(-60 190)">
          <Draw
            d="M180 200 C130 200 120 150 165 140 C170 95 235 85 255 120 C285 90 345 105 345 145 C390 150 390 205 340 205 Z"
            start={16}
            dur={22}
            fill={C.cloud}
          />
        </g>

        <g transform="translate(-290 420)">
          <Draw d="M350 360 L350 560 L650 560 L650 360 Z" start={28} dur={22} fill={C.orange} />
          <Draw d="M320 365 L500 230 L680 365 Z" start={42} dur={18} fill={C.salmon} />
          <Draw d="M590 295 L590 235 L630 235 L630 330" start={54} dur={10} />
          <Draw d="M470 560 L470 450 L540 450 L540 560" start={58} dur={12} fill={C.blue} />
          <Draw d="M385 410 h60 v60 h-60 z M415 410 v60 M385 440 h60" start={66} dur={14} fill="#fff1b8" />
          <Draw d="M610 215 q-20 -25 5 -45 q25 -20 0 -45" start={72} dur={12} width={5} stroke="#9a9ab0" />
        </g>

        <g transform="translate(-360 420)">
          <Draw d="M820 560 L822 440 M870 560 L868 440" start={62} dur={10} />
          <Draw
            d="M790 450 C730 440 730 340 790 330 C790 270 880 260 895 320 C950 330 955 430 890 450 Z"
            start={70}
            dur={20}
            fill={C.green}
          />
        </g>

        <g transform="translate(-330 420)">
          <Draw d="M980 560 L982 505" start={80} dur={8} stroke="#3a7d44" />
          <Draw d={circle(982, 488, 18)} start={86} dur={8} fill={C.pink} />
        </g>
      </g>
    </Fade>
  );
};

const Finale: React.FC = () => {
  const f = useCurrentFrame();
  const bx = interpolate(f, [0, 64], [70, 650], clamp);
  const by = 858 - Math.abs(Math.sin(f * 0.22)) * 110;
  return (
    <>
      <Smiley x={bx} y={by} s={popIn(f, 0)} />
      {[0, 1, 2, 3, 4].map((i) => {
        const t = f - (16 + i * 9);
        if (t < 0) return null;
        return (
          <Heart
            key={i}
            x={320 + Math.sin(t * 0.12 + i) * 28 + i * 6}
            y={570 - t * 3.2}
            s={0.55 + (i % 3) * 0.12}
            color={[C.pink, "#ffb3c6", "#ff758f"][i % 3]}
            op={interpolate(t, [0, 8, 45, 60], [0, 1, 1, 0], clamp)}
          />
        );
      })}
    </>
  );
};

export const Scene: React.FC = () => {
  const {durationInFrames: end} = useVideoConfig();
  const a = lineFrame("v2", -0.15);
  const b = lineFrame("v3", -0.15);
  return (
    <DoodleCanvas>
      <Sequence layout="none" from={0} durationInFrames={a + 12}>
        <Title />
      </Sequence>
      <Sequence layout="none" from={a} durationInFrames={b - a + 6}>
        <House />
      </Sequence>
      <Sequence layout="none" from={b} durationInFrames={end - b}>
        <Finale />
      </Sequence>
    </DoodleCanvas>
  );
};
