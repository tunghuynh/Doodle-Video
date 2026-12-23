import React from "react";
import {Easing, interpolate, Sequence, useCurrentFrame, useVideoConfig} from "remotion";
import {Draw, DoodleCanvas, HandText, Heart, INK, Star, circle, clamp, fade, popIn, sketch} from "../doodle-kit";
import {lineFrame} from "../timeline";

const TERRA = "#e8835a", PINE = "#4f9d7e", LAMP = "#ffd166", NIGHT = "#35436b", ROSE = "#ff8fab",
  SKY = "#a9d6f5", CREAM = "#fff6da", RED = "#e63946", GREY = "#d9d5c9", SKIN = "#ffd9b3";

// ===== khối cơ bản =====
const rr = (x: number, y: number, w: number, h: number, r = 14) =>
  `M${x + r} ${y} L${x + w - r} ${y} Q${x + w} ${y} ${x + w} ${y + r} L${x + w} ${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} L${x + r} ${y + h} Q${x} ${y + h} ${x} ${y + h - r} L${x} ${y + r} Q${x} ${y} ${x + r} ${y} Z`;
const P: React.FC<{d: string; fill?: string; w?: number; stroke?: string}> = ({d, fill = "none", w = 5, stroke = INK}) => (
  <path d={sketch(d, 1.2)} fill={fill} stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
);
const Pop: React.FC<{at?: number; x?: number; y?: number; s?: number; rot?: number; children: React.ReactNode}> = ({at = 0, x = 0, y = 0, s = 1, rot = 0, children}) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  return <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s * popIn(f, at, 11)})`}>{children}</g>;
};
/** máy quay: phóng/lia quanh tâm (cx, cy) */
const Cam: React.FC<{keys: number[]; s: number[]; cx?: number[]; cy?: number[]; children: React.ReactNode}> = ({keys, s, cx, cy, children}) => {
  const f = useCurrentFrame();
  const o = {...clamp, easing: Easing.inOut(Easing.cubic)};
  const k = interpolate(f, keys, s, o);
  const x = cx ? interpolate(f, keys, cx, o) : 360;
  const y = cy ? interpolate(f, keys, cy, o) : 560;
  return <g transform={`translate(360 560) scale(${k}) translate(${-x} ${-y})`}>{children}</g>;
};
/** chuyển cảnh: trượt ngang + mờ */
const Page: React.FC<{children: React.ReactNode; last?: boolean}> = ({children, last}) => {
  const f = useCurrentFrame();
  const {durationInFrames: d} = useVideoConfig();
  const x = interpolate(f, [0, 10], [90, 0], {...clamp, easing: Easing.out(Easing.cubic)}) + (last ? 0 : interpolate(f, [d - 8, d], [0, -90], clamp));
  const op = Math.min(fade(f, 0, 7), last ? 1 : fade(f, d - 8, d, 1, 0));
  return <g transform={`translate(${x} 0)`} opacity={op}>{children}</g>;
};
const Label: React.FC<{x: number; y: number; w: number; size?: number; fill?: string; children: string; rot?: number}> = ({x, y, w, size = 40, fill = LAMP, children, rot = -2}) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <P d={rr(-w / 2, -size, w, size * 1.45, 16)} fill={fill} />
    <HandText x={0} y={0} size={size}>{children}</HandText>
  </g>
);

// ===== nhân vật =====
type Mood = "happy" | "wink" | "sleep" | "surprise";
const Face: React.FC<{mood: Mood; y?: number}> = ({mood, y = 0}) => {
  const f = useCurrentFrame();
  const blink = f % 75 > 70;
  const eye = (x: number, shut: boolean) =>
    shut ? <P key={x} d={`M${x - 12} ${y} Q${x} ${y + 10} ${x + 12} ${y}`} /> : <circle key={x} cx={x} cy={y} r={7} fill={INK} />;
  return (
    <g>
      {eye(-28, mood === "sleep" || blink)}
      {eye(28, mood === "sleep" || mood === "wink" || blink)}
      {mood === "surprise" || mood === "sleep" ? (
        <circle cx={0} cy={y + 30} r={mood === "sleep" ? 8 + 3 * Math.sin(f / 9) : 11} fill="#8a3b4a" stroke={INK} strokeWidth={4} />
      ) : (
        <P d={`M-20 ${y + 22} Q0 ${y + 44} 20 ${y + 22}`} />
      )}
      <circle cx={-48} cy={y + 20} r={10} fill={ROSE} opacity={0.6} />
      <circle cx={48} cy={y + 20} r={10} fill={ROSE} opacity={0.6} />
    </g>
  );
};
const Hat: React.FC = () => (
  <g>
    <P d="M-55 -112 Q-10 -200 60 -170 L88 -130 L52 -140 L55 -112 Z" fill={RED} />
    <P d={rr(-66, -122, 132, 24, 12)} fill="#fff" />
    <P d={circle(90, -126, 15)} fill="#fff" />
  </g>
);
/** Bé Máy Chủ — gốc toạ độ ở giữa thân */
const Server: React.FC<{mood?: Mood; hat?: boolean; fill?: string; wave?: boolean}> = ({mood = "happy", hat, fill = SKY, wave}) => {
  const f = useCurrentFrame();
  const a = wave ? Math.sin(f / 5) * 16 : 0;
  return (
    <g transform={`translate(0 ${mood === "sleep" ? Math.sin(f / 9) * 3 : Math.sin(f / 7) * 4})`}>
      <P d="M-40 100 L-45 140 L-65 142 M40 100 L45 140 L65 142" w={7} />
      <P d={`M-78 10 Q-120 30 -118 70 M78 10 Q122 ${-4 + a} 124 ${-44 + a}`} w={7} />
      <P d={rr(-80, -105, 160, 210, 24)} fill={fill} w={6} />
      <P d="M-58 45 L58 45 M-58 75 L58 75" />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={-42 + i * 20} cy={-80} r={6} fill={mood === "sleep" ? GREY : [PINE, LAMP, TERRA][(i + Math.floor(f / 8)) % 3]} stroke={INK} strokeWidth={3} />
      ))}
      <Face mood={mood} y={-35} />
      {hat ? <Hat /> : null}
    </g>
  );
};
/** Bạn Coder — gốc ở giữa mặt bàn */
const Coder: React.FC<{sweater?: string; mood?: Mood; type?: boolean}> = ({sweater = PINE, mood = "happy", type = true}) => {
  const f = useCurrentFrame();
  const t = type ? Math.sin(f * 1.3) * 5 : 0;
  return (
    <g>
      <P d="M-70 0 Q-70 -75 0 -80 Q70 -75 70 0 Z" fill={sweater} />
      <P d={circle(0, -130, 56)} fill={SKIN} />
      <P d="M-58 -140 Q-55 -205 8 -196 Q62 -196 58 -135 Q30 -175 -58 -140 Z" fill={NIGHT} />
      <g transform="translate(0 -122) scale(0.72)"><Face mood={mood} y={0} /></g>
      <P d={rr(-52, -52, 104, 62, 8)} fill={GREY} />
      <circle cx={0} cy={-22} r={9} fill="#fff" stroke={INK} strokeWidth={3} />
      <P d={`M-82 ${-4 + t} q14 -16 28 0 M54 ${-4 - t} q14 -16 28 0`} />
      <P d="M-130 14 L130 14" w={8} />
      <P d={rr(88, -30, 30, 42, 6)} fill={TERRA} />
      <P d="M118 -20 q18 8 0 22 M98 -42 q-8 -12 0 -22 M110 -42 q-8 -12 0 -22" w={4} />
    </g>
  );
};
const Gift: React.FC<{open?: number; text?: string}> = ({open = 0, text = "x2"}) => (
  <g>
    <P d={rr(-95, -30, 190, 150, 12)} fill={RED} />
    <P d="M-16 -30 L-16 120 L16 120 L16 -30" fill={LAMP} />
    <g transform={`translate(${open * 70} ${-open * 90}) rotate(${open * 24})`}>
      <P d={rr(-112, -68, 224, 42, 10)} fill={TERRA} />
      <P d="M0 -68 C-60 -130 -80 -70 0 -68 C80 -70 60 -130 0 -68 Z" fill={LAMP} />
    </g>
    <circle cx={0} cy={45} r={46} fill="#fff" stroke={INK} strokeWidth={5} />
    <HandText x={0} y={66} size={62} fill={RED}>{text}</HandText>
  </g>
);

export const CoverArt: React.FC = () => (
  <g>
    <Pop at={10} x={250} y={870} s={1.05}><Server mood="wink" hat /></Pop>
    <Pop at={18} x={470} y={920} s={0.8} rot={5}><Gift /></Pop>
    <Pop at={26} x={545} y={740}>
      <P d={rr(-70, -48, 140, 96, 10)} fill={CREAM} />
      <P d="M-70 -16 L70 -16 M-70 18 L70 18" w={4} />
      {[-42, -14, 14, 42].map((x, i) => (
        <g key={x}>
          <circle cx={x - (i % 2) * 6} cy={-16} r={10} fill={TERRA} stroke={INK} strokeWidth={3} />
          <circle cx={x + (i % 2) * 8} cy={18} r={10} fill={PINE} stroke={INK} strokeWidth={3} />
        </g>
      ))}
    </Pop>
  </g>
);

// ===== cảnh 1: món quà =====
const GiftScene: React.FC<{reset: number}> = ({reset}) => {
  const f = useCurrentFrame();
  const open = interpolate(f, [12, 26], [0, 1], {...clamp, easing: Easing.out(Easing.back(1.6))});
  const fill = interpolate(f, [24, reset], [0.12, 0.62], clamp);
  return (
    <Cam keys={[0, 30, reset - 8, reset + 10]} s={[1.18, 1, 1, 1.06]} cy={[400, 560, 560, 600]}>
      <Pop at={0} x={360} y={360}><Gift open={open} /></Pop>
      {f > 16 ? [0, 1, 2, 3, 4].map((i) => (
        <Star key={i} x={360 + Math.cos(i * 1.5 - 3) * 210 * popIn(f, 16 + i, 16)} y={300 + Math.sin(i * 1.5 - 3) * 130} s={0.3 * popIn(f, 16 + i)} rot={f * 2 + i * 40} />
      )) : null}
      {/* pin hạn mức + rùa */}
      <Pop at={24} x={360} y={580}>
        <P d={rr(-250, -36, 500, 72, 20)} fill="#fff" />
        <P d={rr(-240, -26, 480 * fill, 52, 12)} fill={PINE} />
        <g transform={`translate(${-240 + 480 * fill + 30} -52)`}>
          <P d="M-32 10 Q-28 -32 8 -30 Q40 -26 40 10 Z" fill="#9bd47a" />
          <P d={circle(54, -2, 15)} fill="#c7e8a6" />
          <circle cx={59} cy={-6} r={3.5} fill={INK} />
          <P d={`M-22 10 l${-4 + Math.sin(f / 6) * 4} 14 M24 10 l${4 - Math.sin(f / 6) * 4} 14`} w={7} />
        </g>
      </Pop>
      {/* lịch */}
      <Pop at={34} x={210} y={770} rot={-4}>
        <P d={rr(-110, -90, 220, 180, 14)} fill="#fff" />
        <P d={rr(-110, -90, 220, 48, 14)} fill={RED} />
        <P d="M-60 -108 L-60 -74 M60 -108 L60 -74" w={9} />
        <HandText x={0} y={36} size={64}>{f < reset - 20 ? "21/12" : "03/01"}</HandText>
      </Pop>
      {/* nút reset + đồng hồ cát */}
      <Pop at={reset} x={500} y={755}>
        <P d={circle(0, 0, 80)} fill={RED} />
        <path d={sketch("M-36 -8 A38 38 0 1 1 -26 28")} fill="none" stroke="#fff" strokeWidth={13} strokeLinecap="round" />
        <P d="M-58 -16 L-34 -2 L-20 -28" stroke="#fff" w={10} />
      </Pop>
      <Pop at={reset + 16} x={618} y={690} rot={Math.sin(f / 8) * 8}>
        <P d="M-30 -48 L30 -48 L5 0 L30 48 L-30 48 L-5 0 Z" fill={CREAM} />
        <P d="M-16 -30 L16 -30 L0 -6 Z M-22 46 L22 46 L0 24 Z" fill={LAMP} w={3} />
      </Pop>
      <Pop at={reset + 34} x={470} y={895}><Label x={0} y={0} w={330} size={44}>15:00 · 25/12</Label></Pop>
    </Cam>
  );
};

// ===== cảnh 2: vùng cấm =====
const Fence: React.FC = () => {
  const f = useCurrentFrame();
  const {durationInFrames: d} = useVideoConfig();
  const items = [
    {x: 145, name: "API", icon: <g><P d={rr(-36, -26, 72, 62, 14)} fill={LAMP} /><P d="M-18 -26 L-18 -62 M18 -26 L18 -62 M0 36 Q0 70 34 68" w={9} /></g>},
    {x: 360, name: "credits", icon: <g><P d={circle(0, 0, 50)} fill={LAMP} /><HandText x={0} y={20} size={60}>$</HandText></g>},
    {x: 575, name: "cloud", icon: <P d="M-52 30 C-92 24 -80 -28 -40 -22 C-36 -68 34 -68 38 -26 C82 -34 92 30 50 30 Z" fill={SKY} />},
  ];
  return (
    <Cam keys={[0, d]} s={[0.96, 1.06]}>
      <Pop at={0} x={360} y={340} s={0.95}><Server mood="happy" hat /></Pop>
      {Array.from({length: 8}, (_, i) => (
        <Draw key={i} d={`M${45 + i * 90} 620 L${45 + i * 90} 530`} start={2 + i} dur={6} width={10} />
      ))}
      <Draw d="M30 552 Q360 575 690 550" start={6} dur={14} />
      <Draw d="M30 592 Q360 615 690 590" start={10} dur={14} />
      {items.map((it, i) => {
        const at = 14 + i * Math.round((d - 45) / 3);
        return (
          <g key={it.name}>
            <Pop at={at} x={it.x} y={745}>{it.icon}</Pop>
            <Pop at={at + 4} x={it.x} y={878}><Label x={0} y={0} w={180} size={38} fill="#fff">{it.name}</Label></Pop>
            <Pop at={at + 12} x={it.x} y={740} rot={-8}><P d="M-55 -55 L55 55 M55 -55 L-55 55" stroke={RED} w={15} /></Pop>
          </g>
        );
      })}
    </Cam>
  );
};

// ===== cảnh 3a: nước Mỹ + doanh nghiệp =====
const UsScene: React.FC<{biz: number}> = ({biz}) => {
  const f = useCurrentFrame();
  const C = 2 * Math.PI * 82;
  const p = interpolate(f, [18, 48], [0, 0.23], clamp);
  return (
    <Cam keys={[0, biz - 10, biz + 14]} s={[1.08, 1, 1.02]} cy={[420, 560, 580]}>
      <Draw d="M90 260 L150 215 L290 235 L400 228 L432 258 L480 252 L488 220 L540 228 L525 270 L575 250 L600 282 L556 318 L540 360 L505 395 L520 455 L497 462 L470 420 L400 425 L362 440 L330 478 L298 432 L226 418 L140 396 L100 345 Z" start={2} dur={26} fill={SKY} />
      {[[190, 300], [280, 345], [380, 300], [460, 355], [520, 300], [235, 375]].map(([x, y], i) => (
        <Pop key={i} at={20 + i * 3} x={x} y={y}><circle r={12 + 3 * Math.sin(f / 5 + i)} fill={LAMP} stroke={INK} strokeWidth={4} /></Pop>
      ))}
      <Pop at={16} x={555} y={490}>
        <circle r={82} fill="#fff" stroke={GREY} strokeWidth={26} />
        <circle r={82} fill="none" stroke={TERRA} strokeWidth={26} strokeDasharray={`${p * C} ${C}`} transform="rotate(-90)" />
        <HandText x={0} y={20} size={58}>23%</HandText>
      </Pop>
      {[0, 1, 2].map((b) => {
        const x = 75 + b * 135, top = 600 - (b === 1 ? 55 : 0);
        return (
          <Pop key={b} at={biz + b * 4} x={x} y={0}>
            <P d={rr(0, top, 112, 910 - top, 8)} fill={CREAM} />
            {Array.from({length: 12}, (_, i) => {
              const lit = (b * 12 + i) % 16 < 7 && f > biz + 16 + ((b * 12 + i) % 16) * 3;
              return <rect key={i} x={16 + (i % 3) * 30} y={top + 22 + Math.floor(i / 3) * 52} width={20} height={32} rx={4} fill={lit ? TERRA : "#fff"} stroke={INK} strokeWidth={3} />;
            })}
          </Pop>
        );
      })}
      <Pop at={biz + 34} x={560} y={760}><Label x={0} y={0} w={190} size={62}>43,5%</Label></Pop>
    </Cam>
  );
};

// ===== cảnh 3b: nghỉ lễ → phòng máy =====
const Holiday: React.FC<{room: number; cost: number}> = ({room, cost}) => {
  const f = useCurrentFrame();
  const walk = interpolate(f, [4, room], [110, 800], clamp);
  return (
    <>
      {f < room + 8 ? (
        <g opacity={fade(f, room - 4, room + 8, 1, 0)}>
          <Cam keys={[0, room - 22, room + 6]} s={[1, 1, 2.4]} cx={[360, 360, 250]} cy={[560, 560, 470]}>
            <P d={rr(90, 260, 540, 520, 12)} fill={CREAM} />
            {Array.from({length: 12}, (_, i) => {
              const off = f > 12 + i * 4;
              return <rect key={i} x={135 + (i % 4) * 122} y={305 + Math.floor(i / 4) * 130} width={82} height={86} rx={10} fill={off ? NIGHT : LAMP} stroke={INK} strokeWidth={5} />;
            })}
            {[0, 1, 2].map((i) => (
              <g key={i} transform={`translate(${165 + i * 195} 232)`}>
                <P d="M-18 0 L18 0 L18 52 Q52 56 46 78 Q10 96 -18 68 Z" fill={i % 2 ? PINE : RED} />
                <P d={rr(-22, -12, 44, 18, 6)} fill="#fff" />
              </g>
            ))}
            {[0, 1].map((i) => (
              <g key={i} transform={`translate(${walk - i * 200} ${850 - Math.abs(Math.sin(f / 4 + i)) * 14})`}>
                <P d={circle(0, -82, 30)} fill={SKIN} />
                <P d="M-28 0 Q-28 -52 0 -52 Q28 -52 28 0 Z" fill={i ? TERRA : PINE} />
                <P d={rr(-92, -34, 50, 56, 8)} fill={LAMP} />
                <P d="M-78 -34 L-78 -50 L-56 -50 L-56 -34 M-42 -10 L-26 -28 M-10 0 l-10 26 M10 0 l12 26" />
              </g>
            ))}
          </Cam>
        </g>
      ) : null}
      {f >= room - 2 ? (
        <g opacity={fade(f, room - 2, room + 12)}>
          <rect x={-400} y={-400} width={1520} height={2080} fill={NIGHT} opacity={0.16} />
          <Cam keys={[room, cost - 8, cost + 14]} s={[1.12, 1.05, 1]} cx={[300, 420, 360]}>
            {[150, 360, 570].map((x, i) => (
              <g key={x}>
                <Pop at={room + i * 4} x={x} y={470} s={0.95}><Server mood="sleep" fill={["#bfc9e6", SKY, "#c9bfe6"][i]} /></Pop>
                {[0, 1, 2].map((k) => {
                  const t = ((f - room - i * 9 - k * 14) % 45 + 45) % 45;
                  return <HandText key={k} x={x + 60 + t * 0.9} y={380 - t * 2.4} size={28 + t * 0.6} op={interpolate(t, [0, 8, 34, 45], [0, 1, 1, 0])}>z</HandText>;
                })}
              </g>
            ))}
            <Draw d="M40 300 Q110 290 130 220 M40 250 Q85 270 100 232 M55 300 L112 236 M40 275 L122 260" start={room + 14} dur={20} width={3} />
            <P d="M30 640 L690 640" w={8} />
            {/* heo đất vỡ = chi phí đã chi */}
            <Pop at={cost} x={230} y={800}>
              <P d="M-90 0 C-95 -80 60 -100 85 -30 L112 -26 L112 14 L84 18 C70 50 45 60 40 62 L40 88 L12 88 L10 68 L-30 66 L-34 88 L-62 88 L-60 52 C-80 40 -90 20 -90 0 Z" fill={ROSE} />
              <P d="M-20 -74 L2 -34 L-24 -8 L6 26 L-8 66" w={6} />
              <circle cx={52} cy={-24} r={6} fill={INK} />
              <P d="M38 -58 L60 -86 L68 -50" fill={ROSE} />
            </Pop>
            {[0, 1, 2].map((i) => (
              <Pop key={i} at={cost + 8 + i * 4} x={330 + i * 30} y={880 - i * 16}>
                <P d={circle(0, 0, 22)} fill={LAMP} />
              </Pop>
            ))}
            <Pop at={cost + 16} x={505} y={780}><Label x={0} y={0} w={270} size={46} fill="#fff">chi phí chìm</Label></Pop>
          </Cam>
        </g>
      ) : null}
    </>
  );
};

// ===== cảnh 4a: ai còn thức =====
const Awake: React.FC<{list: number; tet: number}> = ({list, tet}) => {
  const f = useCurrentFrame();
  const names = ["Việt Nam", "Hàn", "Singapore", "Malaysia", "Indonesia", "Ấn Độ", "Nhật"];
  const pos = [[140, 560], [360, 560], [580, 560], [140, 760], [360, 760], [580, 760], [360, 900]];
  return (
    <Cam keys={[0, list - 6, list + 18, tet]} s={[1.35, 1.3, 1, 1.03]} cy={[350, 350, 560, 560]}>
      <Pop at={0} x={360} y={300}>
        <circle r={140} fill={SKY} />
        <path d="M0 -140 A140 140 0 0 1 0 140 Z" fill={NIGHT} opacity={0.75} />
        <g transform={`rotate(${Math.sin(f / 30) * 8})`}>
          <P d="M-100 -60 Q-60 -100 -30 -60 Q-40 -20 -80 -10 Z M20 10 Q80 -20 100 30 Q60 90 30 60 Z M-60 40 Q-20 30 -30 90 Z" fill="#9bd47a" w={4} />
        </g>
        <P d={circle(0, 0, 140)} w={7} />
        <HandText x={70} y={-40} size={42} fill="#fff">z z</HandText>
        <circle cx={-118} cy={-118} r={30} fill={LAMP} stroke={INK} strokeWidth={5} />
      </Pop>
      <Pop at={10} x={590} y={225}><Label x={0} y={0} w={190} size={38} fill="#fff" rot={6}>ai thức?</Label></Pop>
      {names.map((n, i) => {
        const at = list + i * 9;
        const small = i === 6;
        return (
          <Pop key={n} at={at} x={pos[i][0]} y={pos[i][1]} s={small ? 0.48 : 0.56}>
            <circle cx={0} cy={-100} r={135} fill={LAMP} opacity={0.35} />
            <Coder sweater={[RED, PINE, TERRA, "#7b6cd9", "#4895ef", "#f4a100", ROSE][i]} />
            <HandText x={small ? 230 : 0} y={small ? -60 : 70} size={small ? 70 : 52}>{n}</HandText>
          </Pop>
        );
      })}
      {f > tet ? [[60, 250], [110, 370]].map(([x, y], i) => (
        <Pop key={i} at={tet + i * 6} x={x} y={y} rot={Math.sin(f / 10 + i) * 7}>
          <P d="M0 -74 L0 -44" />
          <P d="M-36 -36 Q0 -54 36 -36 Q52 0 36 36 Q0 54 -36 36 Q-52 0 -36 -36 Z" fill={RED} />
          <P d="M-20 -44 L20 -44 M-20 44 L20 44 M0 48 L0 74" stroke={LAMP} w={8} />
        </Pop>
      )) : null}
    </Cam>
  );
};

// ===== cảnh 4b: cân =====
const Scale: React.FC = () => {
  const f = useCurrentFrame();
  const {durationInFrames: d} = useVideoConfig();
  const tilt = interpolate(f, [8, 28, d * 0.55, d * 0.75], [0, -8, -8, 11], {...clamp, easing: Easing.inOut(Easing.quad)}) + Math.sin(f / 6);
  const a = (tilt * Math.PI) / 180;
  const end = (s: number) => [360 + Math.cos(a) * 225 * s, 400 + Math.sin(a) * 225 * s];
  const pan = (s: number, child: React.ReactNode, label: string) => {
    const [x, y] = end(s);
    return (
      <g transform={`translate(${x} ${y})`}>
        <P d="M0 0 L-80 190 M0 0 L80 190" w={4} />
        <P d="M-98 190 Q0 250 98 190 Z" fill={CREAM} />
        <g transform="translate(0 140)">{child}</g>
        <HandText x={0} y={300} size={46}>{label}</HandText>
      </g>
    );
  };
  return (
    <Cam keys={[0, d]} s={[0.98, 1.1]} cy={[560, 540]}>
      <P d="M360 400 L360 790 M270 800 L450 800" w={14} />
      <P d={`M${end(-1)[0]} ${end(-1)[1]} L${end(1)[0]} ${end(1)[1]}`} w={12} />
      <P d={circle(360, 400, 22)} fill={LAMP} />
      {pan(-1, <Pop at={6}><Heart x={0} y={0} s={1.5} /></Pop>, "tri ân")}
      {pan(1, <Pop at={22}><P d="M-44 -40 L-44 8 C-44 62 44 62 44 8 L44 -40 L18 -40 L18 8 C18 30 -18 30 -18 8 L-18 -40 Z" fill={RED} /><P d="M-44 -18 L-18 -18 M18 -18 L44 -18" /></Pop>, "giữ chân")}
      <Pop at={14} x={360} y={260}><HandText x={0} y={20} size={110}>?</HandText></Pop>
    </Cam>
  );
};

// ===== cảnh 4c: tháng 3 =====
const March: React.FC = () => {
  const f = useCurrentFrame();
  const {durationInFrames: d} = useVideoConfig();
  return (
    <Cam keys={[0, d]} s={[1, 1.08]}>
      <Pop at={0} x={360} y={470}>
        <P d={rr(-230, -210, 460, 420, 22)} fill="#fff" />
        <P d={rr(-230, -210, 460, 100, 22)} fill={PINE} />
        <P d="M-130 -240 L-130 -170 M130 -240 L130 -170" w={13} />
        <HandText x={0} y={-138} size={62} fill="#fff">tháng 3</HandText>
        <HandText x={-80} y={90} size={170} fill={RED}>x2</HandText>
        <g transform={`translate(120 30) rotate(${Math.sin(f / 9) * 8})`}>
          <P d="M20 -70 C-50 -60 -60 50 20 70 C-90 90 -110 -80 20 -70 Z" fill={LAMP} />
          <Star x={50} y={-30} s={0.25} rot={f} />
        </g>
      </Pop>
      <Pop at={20} x={360} y={750}><Label x={0} y={0} w={330} size={48}>giờ thấp điểm</Label></Pop>
      <Pop at={30} x={575} y={850} s={0.7}><Server mood="wink" /></Pop>
    </Cam>
  );
};

// ===== cảnh 5a: vòng lặp =====
const Loop: React.FC = () => {
  const f = useCurrentFrame();
  const {durationInFrames: d} = useVideoConfig();
  const steps = [
    {x: 360, y: 300, t: "nếm x2", c: LAMP},
    {x: 560, y: 520, t: "quen tay", c: SKY},
    {x: 360, y: 750, t: "thấy chật", c: ROSE},
    {x: 160, y: 520, t: "nâng gói?", c: "#9bd47a"},
  ];
  const arcs = ["M470 320 Q565 350 578 430", "M575 590 Q560 690 470 728", "M250 728 Q160 690 145 590", "M142 430 Q155 350 250 320"];
  const heads = ["M556 410 L579 434 L594 404", "M496 706 L466 730 L498 746", "M128 618 L146 586 L170 612", "M222 304 L254 318 L232 346"];
  const at = steps.map((_, i) => Math.round(6 + (i * (d - 40)) / 4));
  const squeeze = f > at[2] ? 0.72 : 1;
  return (
    <Cam keys={[0, d]} s={[1.04, 0.98]}>
      <g transform={`translate(360 575) scale(0.95)`}>
        <g transform={`scale(${squeeze} 1)`}>
          <Coder mood={f > at[2] && f < at[3] ? "surprise" : "happy"} />
          <P d={rr(-165, -210, 330, 250, 36)} w={8} stroke={f > at[2] && f < at[3] ? RED : PINE} />
        </g>
      </g>
      {steps.map((s, i) => (
        <g key={s.t}>
          <Pop at={at[i]} x={s.x} y={s.y}><Label x={0} y={0} w={210} size={44} fill={s.c}>{s.t}</Label></Pop>
          <Draw d={arcs[i]} start={at[i] + 10} dur={10} width={8} />
          <Draw d={heads[i]} start={at[i] + 19} dur={5} width={8} />
        </g>
      ))}
      <Pop at={4} x={360} y={890}><HandText x={0} y={0} size={42}>công suất theo mùa</HandText></Pop>
    </Cam>
  );
};

// ===== cảnh 5b: guest pass =====
const Pass: React.FC = () => {
  const f = useCurrentFrame();
  const {durationInFrames: d} = useVideoConfig();
  const t = interpolate(f, [8, d - 16], [0, 1], {...clamp, easing: Easing.inOut(Easing.quad)});
  return (
    <Cam keys={[0, d]} s={[1.02, 1.08]}>
      <g transform="translate(170 720)"><Coder type={false} /></g>
      <g transform="translate(550 720)"><Coder sweater={TERRA} mood={t > 0.95 ? "happy" : "surprise"} type={false} /></g>
      <g transform={`translate(${190 + 340 * t} ${430 - Math.sin(Math.PI * t) * 130}) rotate(${-8 + t * 16})`}>
        <P d={rr(-135, -58, 270, 116, 16)} fill={LAMP} />
        <P d="M75 -58 L75 58" w={3} />
        <HandText x={-30} y={0} size={40}>guest pass</HandText>
        <HandText x={-30} y={38} size={32}>7 ngày Pro</HandText>
        <Star x={105} y={0} s={0.28} />
      </g>
      <Pop at={d - 18} x={530} y={820}><Label x={0} y={0} w={220} size={40} fill="#fff">người mới</Label></Pop>
    </Cam>
  );
};

// ===== cảnh 5c: kết =====
const Outro: React.FC<{end: number}> = ({end}) => {
  const f = useCurrentFrame();
  const late = f >= end;
  return (
    <Cam keys={[0, end - 10, end + 30]} s={[1.18, 1.14, 1]} cy={[640, 640, 560]}>
      <Pop at={0} x={250} y={740} s={1.25}><Coder mood={late ? "surprise" : "happy"} /></Pop>
      {!late ? Array.from({length: 7}, (_, i) => {
        const t = (f * 2 + i * 13) % 80;
        return <HandText key={i} x={170 + i * 28 + Math.sin(i * 7) * 14} y={500 - t * 2} size={34} fill={[PINE, TERRA, "#7b6cd9"][i % 3]} op={interpolate(t, [0, 10, 60, 80], [0, 1, 1, 0])}>{["</>", "{ }", ";", "=>"][i % 4]}</HandText>;
      }) : null}
      <Pop at={4} x={550} y={610} s={1.0}><Server mood={late ? "sleep" : "happy"} hat wave={!late} /></Pop>
      {late ? (
        <>
          <Pop at={end} x={360} y={255}>
            <P d={circle(0, 0, 105)} fill="#fff" w={7} />
            <P d={`M0 0 L${Math.sin(Math.min(f - end, 30) / 30 * 3.665) * 62} ${-Math.cos(Math.min(f - end, 30) / 30 * 3.665) * 62} M0 0 L0 -82`} w={9} />
            <P d="M-92 -88 Q-110 -130 -62 -128 M92 -88 Q110 -130 62 -128" w={8} />
          </Pop>
          <Pop at={end + 10} x={360} y={420}><Label x={0} y={0} w={360} size={52}>07:00 · 04/01</Label></Pop>
          <Pop at={end + 24} x={440} y={820} s={0.8}>
            <P d="M0 -55 C-95 -75 -110 60 -30 58 Q0 70 30 58 C110 60 95 -75 0 -55 Z" fill="#f4a100" />
            <P d="M0 -55 Q-40 0 -6 62 M0 -55 Q40 0 6 62 M0 -55 Q-4 -80 16 -88" w={5} />
          </Pop>
          <Pop at={end + 30} x={360} y={920}><HandText x={0} y={0} size={25} fill="#6b6b7a">Góc nhìn cá nhân · Nguồn: Claude Help Center,</HandText><HandText x={0} y={30} size={25} fill="#6b6b7a">Similarweb (11/2026), Ramp AI Index (07/2026)</HandText></Pop>
        </>
      ) : null}
    </Cam>
  );
};

export const Scene: React.FC = () => {
  const {durationInFrames: end} = useVideoConfig();
  const at = (id: string, o = -0.15) => lineFrame(id, o);
  const cuts = [0, at("v3"), at("v4"), at("v5"), at("v7"), at("v8"), at("v9"), at("v10"), at("v11"), at("v12"), end];
  const scenes: React.ReactNode[] = [
    <GiftScene reset={at("v2") - cuts[0]} />,
    <Fence />,
    <UsScene biz={Math.round((at("v5") - at("v4")) * 0.42)} />,
    <Holiday room={Math.round((at("v6") - at("v5")) * 0.55)} cost={at("v6") - at("v5") - 4} />,
    <Awake list={lineFrame("v7", 1.2) - cuts[4]} tet={lineFrame("v7", -1.8, "end") - cuts[4]} />,
    <Scale />,
    <March />,
    <Loop />,
    <Pass />,
    <Outro end={at("v13") - cuts[9]} />,
  ];
  return (
    <DoodleCanvas>
      {scenes.map((s, i) => (
        <Sequence key={i} layout="none" from={cuts[i]} durationInFrames={cuts[i + 1] - cuts[i]}>
          <Page last={i === scenes.length - 1}>{s}</Page>
        </Sequence>
      ))}
    </DoodleCanvas>
  );
};
