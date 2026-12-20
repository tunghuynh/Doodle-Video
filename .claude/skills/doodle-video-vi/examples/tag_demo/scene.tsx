import React from "react";
import {interpolate, Sequence, useCurrentFrame, useVideoConfig} from "remotion";
import {Draw, DoodleCanvas, HandText, PALETTE as C, Star, circle, clamp, fade, popIn} from "../doodle-kit";
import {lineFrame} from "../timeline";

const Fade: React.FC<{children: React.ReactNode; inFrames?: number; outFrames?: number}> = ({children, inFrames = 0, outFrames = 0}) => {
  const f = useCurrentFrame();
  const {durationInFrames: d} = useVideoConfig();
  const op = Math.min(inFrames ? fade(f, 0, inFrames) : 1, outFrames ? fade(f, d - outFrames, d, 1, 0) : 1);
  return <g opacity={op}>{children}</g>;
};

// Bit: hai ô "0" và "1"
const Bits: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Fade outFrames={12}>
      <HandText x={360} y={250} size={54}>Máy tính thường</HandText>
      <g transform="translate(0 40)">
        <Draw d="M110 400 L330 400 L330 620 L110 620 Z" start={6} dur={18} fill={C.skyBlue} />
        <Draw d="M390 400 L610 400 L610 620 L390 620 Z" start={18} dur={18} fill={C.yellow} />
        <g transform={`scale(${popIn(f, 30, 12)})`} style={{transformOrigin: "220px 510px"}}>
          <Draw d={circle(220, 510, 62)} start={30} dur={14} width={14} />
        </g>
        <Draw d="M500 440 L500 580" start={40} dur={10} width={16} stroke={C.red} />
        <HandText x={220} y={700} size={48}>bit = 0</HandText>
        <HandText x={500} y={700} size={48}>bit = 1</HandText>
      </g>
    </Fade>
  );
};

// Qubit: vòng tròn với mũi tên quay, vừa 0 vừa 1
const Qubit: React.FC = () => {
  const f = useCurrentFrame();
  const a = f * 0.12;
  const ax = 360 + Math.cos(a) * 130, ay = 560 + Math.sin(a) * 130;
  return (
    <Fade inFrames={12} outFrames={12}>
      <HandText x={360} y={250} size={54}>Quantum computer</HandText>
      <Draw d={circle(360, 560, 200)} start={4} dur={20} fill={C.cloud} />
      <Draw d="M360 330 L360 790 M140 560 L580 560" start={20} dur={14} width={5} stroke="#9a9ab0" />
      <Draw d={`M360 560 L${ax.toFixed(1)} ${ay.toFixed(1)}`} start={30} dur={4} width={12} stroke={C.red} />
      <g transform={`translate(${ax.toFixed(1)} ${ay.toFixed(1)}) scale(${popIn(f, 30, 10)})`}>
        <Star x={0} y={0} s={0.7} rot={f * 4} />
      </g>
      <HandText x={360} y={860} size={52}>qubit = 0 và 1</HandText>
    </Fade>
  );
};

// Chip + tia sáng: giải bài toán nhanh
const Speed: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <Fade inFrames={12}>
      <HandText x={360} y={250} size={54}>Superposition</HandText>
      <Draw d="M200 420 L520 420 L520 740 L200 740 Z" start={6} dur={20} fill={C.green} />
      <Draw d="M260 480 L460 480 L460 680 L260 680 Z" start={24} dur={14} fill={C.yellow} />
      {[250, 320, 400, 470].map((x, i) => (
        <React.Fragment key={x}>
          <Draw d={`M${x} 420 L${x} 370`} start={36 + i * 3} dur={6} width={8} />
          <Draw d={`M${x} 740 L${x} 790`} start={40 + i * 3} dur={6} width={8} />
        </React.Fragment>
      ))}
      <g transform={`scale(${popIn(f, 46, 12)})`} style={{transformOrigin: "360px 580px"}}>
        <Star x={360} y={580} s={1} rot={f * 5} />
      </g>
      <HandText x={360} y={900} size={50} rot={-3}>giải nhanh hơn rất nhiều!</HandText>
    </Fade>
  );
};

export const Scene: React.FC = () => {
  const {durationInFrames: end} = useVideoConfig();
  const a = lineFrame("v2", -0.15);
  const b = lineFrame("v3", -0.15);
  return (
    <DoodleCanvas>
      <Sequence layout="none" from={0} durationInFrames={a + 12}><Bits /></Sequence>
      <Sequence layout="none" from={a} durationInFrames={b - a + 12}><Qubit /></Sequence>
      <Sequence layout="none" from={b} durationInFrames={end - b}><Speed /></Sequence>
    </DoodleCanvas>
  );
};
