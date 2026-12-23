import React from "react";
import {useCurrentFrame, interpolate, Easing} from "remotion";
import {ThreeCanvas} from "@remotion/three";
import {useThree} from "@react-three/fiber";
import * as THREE from "three";
import {DoodleCanvas, HandText, INK, PALETTE as C, clamp, fade, popIn, sketch} from "../doodle-kit";

type V3 = [number, number, number];
const io = {...clamp, easing: Easing.inOut(Easing.cubic)};
const sm = (f: number, a: number, b: number) => interpolate(f, [a, b], [0, 1], io);
const blinkAt = (f: number, seed = 0) => { const p = (f + seed) % 74; return p < 6 ? 1 - Math.sin((p / 6) * Math.PI) * 0.92 : 1; };

// ===================== Khối dựng =====================
const ball = new THREE.SphereGeometry(1, 48, 36);
const M: React.FC<{color: string; rough?: number; glow?: number}> = ({color, rough = 0.62, glow = 0.12}) => (
  <meshStandardMaterial color={color} roughness={rough} emissive={color} emissiveIntensity={glow} />
);
const Ball: React.FC<{c: string; p?: V3; s?: V3 | number; r?: V3; shadow?: boolean; glow?: number; rough?: number}> = ({c, p, s = 1, r, shadow = true, glow, rough}) => (
  <mesh geometry={ball} position={p} scale={s} rotation={r} castShadow={shadow} receiveShadow={shadow}>
    <M color={c} glow={glow} rough={rough} />
  </mesh>
);
/** Ống cong mềm (tay, chân, đuôi, cành cây): dựng lại mỗi khung nên uốn dẻo được. */
const Bend: React.FC<{a: V3; m: V3; b: V3; r: number; c: string; tip?: number; tipColor?: string}> = ({a, m, b, r, c, tip, tipColor}) => {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...m), new THREE.Vector3(...b));
  return (
    <group>
      <mesh castShadow receiveShadow>
        <tubeGeometry args={[curve, 20, r, 16, false]} />
        <M color={c} />
      </mesh>
      <Ball c={c} p={a} s={r} />
      <Ball c={tipColor ?? c} p={b} s={tip ?? r} />
    </group>
  );
};

// ===================== Người lớn (tỉ lệ thật hơn, cử chỉ điềm đạm) =====================
/** Một đốt tay/chân: ống bo tròn nối hai khớp. */
const Seg: React.FC<{a: V3; b: V3; r: number; c: string}> = ({a, b, r, c}) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  return (
    <mesh position={A.clone().add(B).multiplyScalar(0.5)} quaternion={q} castShadow receiveShadow>
      <capsuleGeometry args={[r, d.length(), 8, 20]} />
      <M color={c} />
    </mesh>
  );
};
const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48);
const chest = lathe([[0.001, 0], [0.5, 0.02], [0.47, 0.45], [0.58, 1.05], [0.64, 1.45], [0.5, 1.68], [0.2, 1.8], [0.001, 1.82]]);

type Look = {skin: string; hair: string; top: string; pants: string; long?: boolean; glasses?: boolean; shirt?: string; tie?: string};
type Pose = {
  blink: number; headYaw?: number; headNod?: number; breathe?: number; sit?: boolean;
  elbowL?: V3; handL?: V3; elbowR?: V3; handR?: V3; footL?: V3; footR?: V3; closed?: boolean;
};
const Person: React.FC<Look & Pose> = (p) => {
  const hipY = p.sit ? 1.35 : 2.05;
  const shY = hipY + 1.45 + (p.breathe ?? 0) * 0.03;
  const elL: V3 = p.elbowL ?? [-0.9, shY - 0.8, 0], haL: V3 = p.handL ?? [-0.95, shY - 1.6, 0.12];
  const elR: V3 = p.elbowR ?? [0.9, shY - 0.8, 0], haR: V3 = p.handR ?? [0.95, shY - 1.6, 0.12];
  const ftL: V3 = p.footL ?? [-0.34, 0.16, p.sit ? 1.1 : 0], ftR: V3 = p.footR ?? [0.34, 0.16, p.sit ? 1.1 : 0];
  return (
    <group>
      {([[-1, ftL], [1, ftR]] as const).map(([side, ft]) => {
        const knee: V3 = p.sit ? [side * 0.32, hipY, 1.0] : [(side * 0.27 + ft[0]) / 2, (hipY + ft[1]) / 2, ft[2] / 2 + 0.04];
        return (
          <group key={side}>
            <Seg a={[side * 0.27, hipY, 0]} b={knee} r={0.22} c={p.pants} />
            <Seg a={knee} b={ft} r={0.18} c={p.pants} />
            <Ball c="#26232b" p={[ft[0], ft[1] - 0.04, ft[2] + 0.14]} s={[0.22, 0.15, 0.4]} rough={0.35} />
          </group>
        );
      })}
      <mesh geometry={chest} position={[0, hipY - 0.1, 0]} scale={[1, 1, 0.62]} castShadow receiveShadow><M color={p.top} /></mesh>
      {p.shirt ? <Ball c={p.shirt} p={[0, hipY + 1.25, 0.3]} s={[0.2, 0.34, 0.1]} shadow={false} /> : null}
      {p.tie ? <Ball c={p.tie} p={[0, hipY + 1.14, 0.385]} s={[0.065, 0.32, 0.04]} shadow={false} /> : null}
      {([[-1, elL, haL], [1, elR, haR]] as const).map(([side, el, ha]) => (
        <group key={side}>
          <Seg a={[side * 0.62, shY, 0]} b={el} r={0.17} c={p.top} />
          <Seg a={el} b={ha} r={0.14} c={p.top} />
          <Ball c={p.skin} p={ha} s={[0.16, 0.19, 0.13]} />
        </group>
      ))}
      <Seg a={[0, hipY + 1.6, 0]} b={[0, hipY + 1.9, 0]} r={0.17} c={p.skin} />
      <group position={[0, hipY + 2.38, 0.03]} rotation={[p.headNod ?? 0, p.headYaw ?? 0, 0]}>
        <Ball c={p.skin} s={[0.55, 0.66, 0.56]} />
        <mesh position={[0, 0.07, -0.03]} rotation={[-0.62, 0, 0]} scale={[0.59, 0.69, 0.61]} castShadow>
          <sphereGeometry args={[1, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.47]} />
          <meshStandardMaterial color={p.hair} roughness={0.55} side={THREE.DoubleSide} />
        </mesh>
        {p.long ? (
          <>
            <Ball c={p.hair} p={[0, -0.22, -0.24]} s={[0.66, 0.8, 0.4]} />
            {[-1, 1].map((k) => <Ball key={k} c={p.hair} p={[k * 0.52, -0.22, -0.06]} s={[0.17, 0.62, 0.24]} />)}
          </>
        ) : null}
        {[-1, 1].map((k) => (
          <group key={k}>
            <Ball c={p.skin} p={[k * 0.55, -0.04, 0]} s={[0.07, 0.13, 0.09]} />
            <mesh geometry={ball} position={[k * 0.2, 0.01, 0.525]} scale={[0.062, p.closed ? 0.012 : 0.075 * p.blink, 0.04]}><meshBasicMaterial color="#201712" /></mesh>
            <mesh position={[k * 0.2, 0.15, 0.53]} rotation={[0, 0, k * -0.06]}><boxGeometry args={[0.19, 0.028, 0.03]} /><meshBasicMaterial color="#2c1f19" /></mesh>
            {p.glasses ? <mesh position={[k * 0.2, 0.01, 0.59]}><torusGeometry args={[0.135, 0.017, 8, 32]} /><meshBasicMaterial color="#22252e" /></mesh> : null}
          </group>
        ))}
        {p.glasses ? <mesh position={[0, 0.03, 0.6]}><boxGeometry args={[0.13, 0.017, 0.017]} /><meshBasicMaterial color="#22252e" /></mesh> : null}
        <Ball c={p.skin} p={[0, -0.13, 0.55]} s={[0.065, 0.11, 0.08]} shadow={false} />
        <mesh position={[0, -0.33, 0.49]}><boxGeometry args={[0.19, 0.028, 0.04]} /><meshBasicMaterial color="#8a4a44" /></mesh>
      </group>
    </group>
  );
};

const ANALYST: Look = {skin: "#e8b592", hair: "#1f1a1c", top: "#27344f", pants: "#1f2638", shirt: "#f4f6fa", tie: "#8c2f39", glasses: true};
const WESTERN: Look = {skin: "#efc3a4", hair: "#8a5a34", top: "#6b7280", pants: "#2f3b52"};
const ASIAN: Look = {skin: "#e6b18c", hair: "#191416", top: "#2f6f6a", pants: "#2b2f3a", long: true};

/** Bàn làm việc + laptop (màn hình quay về phía người ngồi). */
const Desk: React.FC = () => (
  <group>
    <mesh position={[0, 2.05, 1.35]} castShadow receiveShadow><boxGeometry args={[3.4, 0.14, 1.3]} /><M color="#b98a5e" /></mesh>
    {[-1.55, 1.55].map((x) => <mesh key={x} position={[x, 1.0, 1.35]} castShadow><boxGeometry args={[0.12, 2.0, 1.1]} /><M color="#7d5a3c" /></mesh>)}
    <mesh position={[0, 2.16, 1.15]}><boxGeometry args={[1.15, 0.06, 0.6]} /><M color="#c3c9d6" /></mesh>
    <mesh position={[0, 2.5, 1.5]} rotation={[0.25, 0, 0]} castShadow><boxGeometry args={[1.15, 0.7, 0.05]} /><M color="#9aa2b8" /></mesh>
  </group>
);

const Rig: React.FC<{pos: V3; look: V3}> = ({pos, look}) => {
  const camera = useThree((s) => s.camera);
  camera.position.set(...pos); camera.lookAt(...look); camera.updateMatrixWorld();
  return null;
};
const GL = {toneMapping: THREE.NeutralToneMapping};
const rest = (over: Partial<Act> = {}): Act => ({
  blink: 1, mouth: 0, happy: false, look: [0, 0], stretch: 0, lean: 0, headTilt: 0, headNod: 0, ear: 0, tail: 0,
  handL: [-0.75, 0.35, 0.45], handR: [0.75, 0.35, 0.45], footL: [-0.5, 0.2, 0.25], footR: [0.5, 0.2, 0.25], ...over,
});
const mixP = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];


/** Sân khấu 3D phần dưới khung hình: một đĩa sàn tròn để nhân vật diễn. */
const Stage: React.FC<{floor: string; night?: boolean; cam: V3; children: React.ReactNode}> = ({floor, night, cam, children}) => (
  <foreignObject x={0} y={560} width={720} height={660}>
    <ThreeCanvas width={720} height={660} camera={{fov: 27}} shadows="soft" gl={GL}>
      <Rig pos={cam} look={[0, 2.45, 0]} />
      <hemisphereLight args={[night ? "#aebcff" : "#fff6ea", night ? "#4a4f8a" : "#c9a06a", night ? 1.7 : 1.45]} />
      <directionalLight position={[-5, 9, 8]} intensity={night ? 1.8 : 2.0} color={night ? "#bcd0ff" : "#fff1cf"} castShadow shadow-mapSize={[1024, 1024]} shadow-radius={4} shadow-normalBias={0.04}
        shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} />
      <mesh position={[0, -0.25, 0]} receiveShadow><cylinderGeometry args={[4.4, 4.6, 0.5, 64]} /><M color={floor} /></mesh>
      {children}
    </ThreeCanvas>
  </foreignObject>
);

/** Hai cột: hạn mức thường và hạn mức trong dịp lễ (gấp đôi). */
const Meter: React.FC<{f: number; t: number}> = ({f, t}) => (
  <group>
    {([[-0.55, 1.5, "#8a93a8"], [0.55, 1.5 + 1.5 * t, "#2f7de1"]] as const).map(([x, h, c]) => (
      <mesh key={x} position={[x, h / 2, 0]} castShadow receiveShadow><boxGeometry args={[0.8, h, 0.8]} /><M color={c} /></mesh>
    ))}
    <Ball c="#ffd93d" p={[0.55, 1.5 + 1.5 * t + 0.3 + Math.sin(f / 20) * 0.04, 0]} s={0.16 * t} glow={0.5} />
  </group>
);

const Servers: React.FC<{f: number; load: number}> = ({f, load}) => (
  <group>
    {[-2.5, 0, 2.5].map((x, k) => (
      <group key={x} position={[x, 0, -2.2]}>
        <mesh position={[0, 1.5, 0]} castShadow receiveShadow><boxGeometry args={[1.5, 3, 0.9]} /><M color="#3b4270" /></mesh>
        {Array.from({length: 7}, (_, i) => {
          const on = (i * 3 + k * 5) % 7 < load * 7;
          return (
            <group key={i} position={[0, 0.45 + i * 0.36, 0.47]}>
              <mesh><boxGeometry args={[1.25, 0.24, 0.05]} /><M color="#565e96" /></mesh>
              <mesh position={[0.42, 0, 0.05]}><sphereGeometry args={[0.07, 12, 8]} /><meshBasicMaterial color={on && Math.sin(f / 3 + i + k) > -0.4 ? "#6dff9c" : "#2a2f52"} /></mesh>
            </group>
          );
        })}
      </group>
    ))}
  </group>
);

// ===== Thẻ viết tay (nét lượn) =====
const Card: React.FC<{y: number; at: number; h?: number; fill?: string; rot?: number; lines: {t: string; size?: number; color?: string}[]}> = ({y, at, h, fill = "#fffdf6", rot = 0, lines}) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const H = h ?? 34 + lines.reduce((a, l) => a + (l.size ?? 40) * 1.2, 0);
  let cur = -H / 2 + 14;
  return (
    <g transform={`translate(360 ${y + H / 2}) rotate(${rot}) scale(${popIn(f, at, 10)})`}>
      <path d={sketch(`M-314 ${-H / 2} L314 ${-H / 2} L314 ${H / 2} L-314 ${H / 2} Z`, 2.2)} fill={fill} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      {lines.map((l, i) => {
        const s = l.size ?? 40;
        cur += s * 1.2;
        return <HandText key={i} x={0} y={cur - s * 0.22} size={s} fill={l.color ?? INK}>{l.t}</HandText>;
      })}
    </g>
  );
};

const Title: React.FC<{at: number; children: string; fill?: string}> = ({at, children, fill = INK}) => {
  const f = useCurrentFrame();
  return <g transform={`translate(360 120) scale(${popIn(f, at, 10)})`}><HandText x={0} y={0} size={60} fill={fill} rot={-2}>{children}</HandText></g>;
};

// mốc theo khung của Scene (video = 4 s bìa + Scene)
const S2 = 210, S3 = 420, S4 = 645;
const RED = "#e63946", INFO = "#1d6fc4";

export const Scene: React.FC = () => {
  const f = useCurrentFrame();
  const night = f >= S2 && f < S3;
  return (
    <DoodleCanvas bg={night ? "#2f3566" : "#fbf6e9"} watermarkFill={night ? "#fbf6e9" : INK} captions={false}>
      {f < S2 ? (
        <g>
          <Title at={0}>Món quà dịp lễ</Title>
          <Card y={165} at={6} fill="#fff1b8" lines={[{t: "21/12/2026 → 03/01/2027", size: 48}]} />
          <Card y={275} at={42} lines={[{t: "Usage chỉ tính MỘT NỬA", size: 48, color: RED}, {t: "khung 5 giờ và theo tuần", size: 36}, {t: "Pro · Max · Ultra · Team · Ent. theo seat", size: 32}]} />
          <Card y={445} at={84} fill="#d9f2c8" lines={[{t: "+1 lần reset hạn mức", size: 42}, {t: "dùng trước 14:59 ngày 25/12 (giờ VN)", size: 34, color: RED}]} />
          <Stage floor="#d8dee9" cam={[Math.sin(f / 90) * 2.5, 4.4, 14.5]}>
            <group position={[-1.3, 0, 0]} rotation={[0, 0.3, 0]}>
              <Person {...ANALYST} blink={blinkAt(f)} breathe={Math.sin(f / 16)} headYaw={0.12 + Math.sin(f / 40) * 0.1}
                elbowR={[1.15, 2.75, 0.45]} handR={[1.65, 3.1 + sm(f, 40, 55) * 0.25 + Math.sin(f / 18) * 0.06, 0.7]} />
            </group>
            <group position={[1.45, 0, 0]}><Meter f={f} t={sm(f, 44, 90)} /></group>
          </Stage>
          <Card y={1110} at={126} h={96} fill="#ffe1e1" lines={[{t: "KHÔNG áp dụng: API, usage credits,", size: 30, color: RED}, {t: "Bedrock, Google Cloud, Foundry", size: 30, color: RED}]} />
        </g>
      ) : f < S3 ? (
        <g>
          <Title at={S2} fill="#fbf6e9">Phương Tây đi nghỉ</Title>
          <Card y={170} at={S2 + 8} lines={[{t: "Mỹ: 23,09% traffic web claude.ai", size: 40}, {t: "tháng 11/2026 · tổng 1,4 tỷ lượt", size: 30, color: INFO}]} />
          <Card y={315} at={S2 + 55} lines={[{t: "43,5% doanh nghiệp Mỹ", size: 42}, {t: "trả tiền cho Anthropic (Ramp, 7/2026)", size: 32, color: INFO}]} />
          <Card y={460} at={S2 + 108} fill="#fff1b8" rot={-1} lines={[{t: "Nghỉ lễ → GPU chạy rảnh", size: 46, color: RED}, {t: "tặng x2 gần như không tốn thêm (suy đoán)", size: 30}]} />
          <Stage floor="#4a5190" night cam={[Math.sin((f - S2) / 90) * 3, 5.2, 16]}>
            <Servers f={f} load={1 - sm(f, S2 + 20, S2 + 120) * 0.85} />
            {(() => {
              const walk = sm(f, S2 + 70, S3 - 5);
              const x = -0.4 + walk * 3.6, st = walk > 0 && walk < 1 ? Math.sin(f * 0.32) : 0;
              const turn = sm(f, S2 + 56, S2 + 76) * 1.35;
              return (
                <group position={[x, 0, 0.9]} rotation={[0, turn, 0]}>
                  <Person {...WESTERN} blink={blinkAt(f, 20)} breathe={Math.sin(f / 18)} footL={[-0.34, 0.16 + Math.max(0, st) * 0.2, st * 0.55]} footR={[0.34, 0.16 + Math.max(0, -st) * 0.2, -st * 0.55]}
                    handL={[-0.9, 1.95, -0.45]} elbowL={[-0.9, 2.7, -0.2]} />
                  <group position={[-0.95, 0, -0.75]}>
                    <mesh position={[0, 0.75, 0]} castShadow><boxGeometry args={[0.55, 1.1, 0.4]} /><M color="#c2703d" /></mesh>
                    <Seg a={[0, 1.3, 0]} b={[0, 1.95, 0.25]} r={0.05} c="#2b2b33" />
                  </group>
                </group>
              );
            })()}
          </Stage>
        </g>
      ) : f < S4 ? (
        <g>
          <Title at={S3}>Ai còn thức cày?</Title>
          <Card y={170} at={S3 + 8} fill="#d9f2c8" lines={[{t: "Việt Nam · Hàn Quốc · Singapore", size: 40}, {t: "Malaysia · Indonesia · một phần Nhật", size: 40}]} />
          <Card y={320} at={S3 + 52} lines={[{t: "Indonesia: 3,58% claude.ai (11/2026)", size: 36}, {t: "Hàn Quốc: 4,01% claude.com (10/2026)", size: 36}]} />
          <Card y={465} at={S3 + 112} fill="#ffe1e1" rot={1} lines={[{t: "Tri ân người dùng?", size: 48}, {t: "Hay lấp máy rảnh để giữ chân?", size: 40, color: RED}]} />
          <Stage floor="#d3e3ea" cam={[3.5 - sm(f, S3, S4) * 6.5, 5.2, 14.5]}>
            <Person {...ASIAN} sit glasses blink={blinkAt(f, 30)} breathe={Math.sin(f / 15)} headNod={0.14 - sm(f, S3 + 112, S3 + 130) * 0.2}
              elbowL={[-0.85, 2.15, 0.45]} handL={[-0.3, 2.27 + Math.max(0, Math.sin(f * 0.8)) * 0.08, 1.05]}
              elbowR={[0.85, 2.15, 0.45]} handR={[0.3, 2.27 + Math.max(0, -Math.sin(f * 0.8)) * 0.08, 1.05]} />
            <mesh position={[0, 0.65, -0.1]} castShadow><boxGeometry args={[1.2, 1.25, 1.0]} /><M color="#3b4270" /></mesh>
            <mesh position={[0, 2.1, -0.62]} castShadow><boxGeometry args={[1.2, 1.5, 0.16]} /><M color="#3b4270" /></mesh>
            <Desk />
          </Stage>
        </g>
      ) : (
        <g>
          <Title at={S4}>Đổi lại họ được gì?</Title>
          <Card y={170} at={S4 + 8} lines={[{t: "dữ liệu dùng thật · thói quen Claude Code", size: 33}, {t: "khách mới qua guest pass (Max, Ultra)", size: 33}, {t: "không phải nước nào cũng có", size: 28, color: INFO}]} />
          <Card y={345} at={S4 + 84} fill="#fff1b8" rot={-1} lines={[{t: "Mình được lợi thì cứ", size: 46}, {t: "BÀO HẾT CỠ!", size: 82, color: RED}]} />
          <Card y={545} at={S4 + 144} h={92} fill="#d9f2c8" lines={[{t: "đến 07:00 ngày 4/1 (giờ VN) là hết", size: 36}]} />
          <Stage floor="#d8dee9" cam={[Math.sin((f - S4) / 80) * 2.5, 4.3, 16]}>
            <group position={[0, 0, 0.6]}>
              <Person {...ANALYST} blink={blinkAt(f)} breathe={Math.sin(f / 16)} headNod={sm(f, S4 + 84, S4 + 96) * 0.14 - sm(f, S4 + 100, S4 + 114) * 0.14}
                elbowR={[1.05, 2.8, 0.55]} handR={[0.75, 3.35 + sm(f, S4 + 82, S4 + 96) * 0.35, 1.0]} />
            </group>
            <group position={[-2.3, 0, -0.5]} rotation={[0, 0.35, 0]}><Person {...WESTERN} blink={blinkAt(f, 20)} breathe={Math.sin(f / 18)} elbowL={[-0.7, 2.7, 0.3]} handL={[0.35, 2.8, 0.55]} elbowR={[0.7, 2.6, 0.3]} handR={[-0.35, 2.65, 0.6]} /></group>
            <group position={[2.3, 0, -0.5]} rotation={[0, -0.35, 0]}><Person {...ASIAN} glasses blink={blinkAt(f, 40)} breathe={Math.sin(f / 17)} headYaw={-0.2} /></group>
          </Stage>
          <HandText x={360} y={1190} size={28} op={fade(f, S4 + 150, S4 + 160)}>Phân tích vui thôi, động cơ là suy đoán</HandText>
        </g>
      )}
    </DoodleCanvas>
  );
};

export const CoverArt: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <foreignObject x={0} y={690} width={720} height={520}>
      <ThreeCanvas width={720} height={520} camera={{fov: 30}} shadows="soft" gl={GL}>
        <Rig pos={[Math.sin(f / 60 - 0.6) * 1.5, 4, 12.5]} look={[0, 2.5, 0]} />
        <hemisphereLight args={["#fff6ea", "#c9a06a", 1.4]} />
        <directionalLight position={[-5, 9, 8]} intensity={2} color="#fff1cf" />
        <group position={[-1.4, 0, 0]} rotation={[0, 0.3, 0]}>
          <Person {...ANALYST} blink={blinkAt(f, 8)} breathe={Math.sin(f / 16)} headYaw={0.1} elbowR={[1.15, 2.75, 0.45]} handR={[1.55, 3.2, 0.7]} />
        </group>
        <group position={[1.3, 0, 0]}><Meter f={f} t={sm(f, 24, 56)} /></group>
      </ThreeCanvas>
    </foreignObject>
  );
};
