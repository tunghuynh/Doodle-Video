import React from "react";
import {useCurrentFrame, interpolate, Easing} from "remotion";
import {ThreeCanvas} from "@remotion/three";
import {useThree} from "@react-three/fiber";
import * as THREE from "three";
import {DoodleCanvas, HandText, Heart, Star, clamp, fade, popIn} from "../doodle-kit";
import {lineFrame} from "../timeline";

type V3 = [number, number, number];
// độ to tiếng theo từng khung của mỗi câu, để nhép miệng
const ENV: Record<string, number[]> = /*ENV*/{"v1":[0.29,0.49,0.6,0.66,0.67,0.61,0.54,0.52,0.39,0.44,0.51,0.3,0.83,0.8,0.78,0.64,0.57,0,0.27,1.0,1.0,1.0,0.68,0,0.16,0.84,1.0,1.0,0.9,0.87,0.82,0.75,0.39,0.47,0.55,0.56,0.39,0.17,0.12,0.66,0.7,0.56,0.23,0,0.55,0.64,0.36,0.39,0.36,0.47,0.61,0.96,0.7,0.15],"v2":[0.45,1.0,0.83,0.44,0.55,0.67,1.0,1.0,1.0,1.0,0.68,0.28,0,0,0,0,0.15,0.46,0.7,0.38,0,0,0.16,0.66,0.86,0.67,0.47,0.64,1.0,0.29,0,0.57,0.79,0.13,0,0,0.63,0.82,0.55,0.55,0.82,0.7,0.46,0.45,0.72,0.9,0.79,0.66,0.52,0.24,0],"v3":[0.94,0.79,0.41,0,0.4,0.58,0.58,0.78,0.98,0.89,0.8,0.38,0.19,0.34,0.87,0.58,0.55,0.53,0.85,1.0,1.0,0.82,0.63,0.41,0,0,0.44,0.82,0.56,0.53,0.41,0.51,0.65,0.69,0.14,0.41,0.94,1.0,1.0,0.74,0.37,0.32,0.35,0.56,0.77,0.73,0.32,0,0,0,0,0,0,0,0,0,0.22,0.7,0.94,0.97,0.46,0.19,1.0,1.0,1.0,0.77,0.34,0,0],"v4":[0,0.84,0.76,0.5,0.13,0,0.81,0.84,0.72,0.83,0.8,0.34,0.72,0.74,0.57,0.57,0.57,0.68,0.7,0.73,0.69,0.63,0.55,0.46,0,0,0,0,0,0,0,0,0,0.73,0.96,0.53,0.94,0.91,0,0.72,1.0,1.0,1.0,0.87,0.72,0.63,0.79,0.97,0.82,0.74,0.78,0.89,0.88,1.0,0.92,0.89,0.82,0.79,0.37,0.23,0,0,0,0.8,1.0,1.0,1.0,1.0,0.81,0,0.2,0.58,0.77,0.65,0.45,0,0,0.16,0.63,0.7,0.69,0.63,0.71,1.0,0.92,0.57,0.12,0,0.74,1.0,0.91,0.75,0.88,0.85,0.83,0.82,0.89,0.88,0.86,0.73,0.69,0.38]}/*ENV*/;

// ===================== Chuyển động =====================
const io = {...clamp, easing: Easing.inOut(Easing.cubic)};
const sm = (f: number, a: number, b: number) => interpolate(f, [a, b], [0, 1], io);
const lin = (f: number, a: number, b: number) => interpolate(f, [a, b], [0, 1], clamp);
/** Dao động tắt dần sau thời điểm t0: nảy, rung đuôi, đàn hồi. */
const wobble = (f: number, t0: number, freq = 0.55, decay = 0.13) => (f < t0 ? 0 : Math.sin((f - t0) * freq) * Math.exp(-(f - t0) * decay));
const mouthAt = (f: number, id: string) => ENV[id]?.[f - lineFrame(id)] ?? 0;
const blinkAt = (f: number, seed = 0) => {
  const p = (f + seed) % 74;
  return p < 6 ? 1 - Math.sin((p / 6) * Math.PI) * 0.92 : 1;
};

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

/** Mắt 3D: tròng trắng, mống mắt, hai đốm sáng; chớp mắt và cười híp. */
const Eye: React.FC<{p: V3; size: number; blink: number; happy: boolean; iris: string; look?: [number, number]}> = ({p, size, blink, happy, iris, look = [0, 0]}) => (
  <group position={p} scale={size}>
    {happy ? (
      <mesh position={[0, -0.25, 0.2]}>
        <torusGeometry args={[0.72, 0.16, 12, 32, Math.PI]} />
        <meshBasicMaterial color="#2b1a12" />
      </mesh>
    ) : (
      <group scale={[1, blink, 1]}>
        <Ball c="#ffffff" s={[0.86, 1.05, 0.34]} glow={0.45} shadow={false} />
        <group position={[look[0] * 0.2, look[1] * 0.2, 0.2]}>
          <mesh geometry={ball} scale={[0.62, 0.74, 0.22]}><meshBasicMaterial color="#2b1a12" /></mesh>
          <mesh geometry={ball} scale={[0.45, 0.52, 0.2]} position={[0, -0.1, 0.05]}><meshBasicMaterial color={iris} /></mesh>
          <mesh geometry={ball} scale={[0.28, 0.34, 0.18]} position={[0, 0.02, 0.1]}><meshBasicMaterial color="#120a06" /></mesh>
          <mesh geometry={ball} scale={[0.2, 0.23, 0.1]} position={[0.22, 0.3, 0.27]}><meshBasicMaterial color="#fff" /></mesh>
          <mesh geometry={ball} scale={0.09} position={[-0.2, -0.28, 0.27]}><meshBasicMaterial color="#fff" /></mesh>
        </group>
      </group>
    )}
  </group>
);

const Mouth: React.FC<{p: V3; open: number; w?: number}> = ({p, open, w = 1}) => (
  <group position={p}>
    {open < 0.12 ? (
      <mesh rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.16 * w, 0.028, 8, 24, Math.PI]} />
        <meshBasicMaterial color="#5a2320" />
      </mesh>
    ) : (
      <group position={[0, -0.1 * open, 0]}>
        <mesh geometry={ball} scale={[0.2 * w, 0.05 + 0.19 * open, 0.09]}><meshBasicMaterial color="#7a1f2a" /></mesh>
        <mesh geometry={ball} scale={[0.12 * w, 0.08 * open + 0.02, 0.06]} position={[0, -0.09 * open, 0.06]}><meshBasicMaterial color="#ff7d8c" /></mesh>
      </group>
    )}
  </group>
);

type Paw = V3;
type Act = {
  blink: number; mouth: number; happy: boolean; look: [number, number];
  stretch: number; // >0 kéo dài, <0 bẹp
  lean: number; headTilt: number; headNod: number; ear: number; tail: number;
  handL: Paw; handR: Paw; footL: Paw; footR: Paw;
};

// ===================== Cún cứu hộ Bắp =====================
const FUR = "#f0a14a", CREAM = "#fff0d6", BLUE = "#2f7de1", DARK = "#2b1a12";
const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48);
const pear = lathe([[0.001, 0], [0.55, 0.03], [0.78, 0.25], [0.8, 0.55], [0.66, 0.95], [0.5, 1.22], [0.001, 1.34]]);
const vest = lathe([[0.815, 0.34], [0.82, 0.55], [0.685, 0.95], [0.525, 1.22]]);

const Pup: React.FC<Act> = (a) => {
  const sy = 1 + a.stretch, sx = 1 / Math.sqrt(sy);
  return (
    <group>
      {[[-1, a.footL] as const, [1, a.footR] as const].map(([s, ft]) => (
        <Bend key={s} a={[s * 0.4, 0.75 * sy, 0]} m={[(s * 0.4 + ft[0]) / 2 + s * 0.12, (0.75 + ft[1]) / 2, ft[2] / 2 + 0.25]} b={ft} r={0.2} c={FUR} tip={0.3} tipColor={CREAM} />
      ))}
      <group position={[0, 0.5, 0]} rotation={[a.lean, 0, 0]} scale={[sx, sy, sx]}>
        <Bend a={[0, 0.3, -0.65]} m={[a.tail * 0.5, 0.6, -1.35]} b={[a.tail, 1.3, -1.15]} r={0.17} c={FUR} tipColor={CREAM} tip={0.23} />
        <mesh geometry={pear} castShadow receiveShadow><M color={FUR} /></mesh>
        <Ball c={CREAM} p={[0, 0.5, 0.36]} s={[0.52, 0.6, 0.52]} />
        <mesh geometry={vest} castShadow><meshStandardMaterial color={BLUE} roughness={0.55} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.815, 0.045, 10, 64]} /><M color="#ffe24a" glow={0.4} /></mesh>
        {([[-1, a.handL], [1, a.handR]] as const).map(([s, h]) => (
          <Bend key={s} a={[s * 0.55, 0.98, 0.12]} m={[(s * 0.55 + h[0]) / 2 + s * 0.45, (0.98 + h[1]) / 2 - 0.12, (0.12 + h[2]) / 2 + 0.2]} b={h} r={0.17} c={FUR} tip={0.25} tipColor={CREAM} />
        ))}
        <group position={[0, 2.12, 0.05]} rotation={[a.headNod, 0, a.headTilt]}>
          <Ball c={FUR} s={[1.16, 1.0, 1.0]} />
          <Ball c={CREAM} p={[0, -0.34, 0.58]} s={[0.66, 0.46, 0.56]} />
          <Ball c={CREAM} p={[0, 0.2, 0.9]} s={[0.17, 0.48, 0.14]} shadow={false} />
          <Ball c={DARK} p={[0, -0.17, 1.14]} s={[0.2, 0.14, 0.13]} rough={0.25} />
          <Mouth p={[0, -0.43, 1.1]} open={a.mouth} w={1.25} />
          {[-1, 1].map((s) => (
            <React.Fragment key={s}>
              <Eye p={[s * 0.43, 0.13, 0.9]} size={0.29} blink={a.blink} happy={a.happy} iris="#8a4a1e" look={a.look} />
              <Ball c="#ff8f8f" p={[s * 0.78, -0.24, 0.7]} s={[0.17, 0.1, 0.06]} shadow={false} />
              <group position={[s * 0.86, 0.55, -0.05]} rotation={[0, 0, s * (-0.55 - a.ear)]}>
                <Ball c="#c9702a" p={[s * 0.12, -0.45, 0]} s={[0.3, 0.64, 0.17]} />
              </group>
            </React.Fragment>
          ))}
          {/* mũ cứu hộ */}
          <group position={[0, 0.72, -0.02]} rotation={[-0.18, 0, 0]}>
            <mesh castShadow scale={[0.86, 0.62, 0.86]}><sphereGeometry args={[1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} /><M color={BLUE} /></mesh>
            <Ball c="#1f5fb8" p={[0, 0.02, 0.62]} s={[0.66, 0.08, 0.46]} />
            <Ball c="#ffe24a" p={[0, 0.3, 0.8]} s={[0.17, 0.17, 0.08]} glow={0.5} />
          </group>
        </group>
      </group>
    </group>
  );
};

// ===================== Mèo con Mơ =====================
const KIT = "#f3f0ee", GREY = "#9aa4bd";
const cone = new THREE.ConeGeometry(0.4, 0.66, 32);
const Kitten: React.FC<Act> = (a) => {
  const sy = 1 + a.stretch, sx = 1 / Math.sqrt(sy);
  return (
    <group>
      {[[-1, a.footL] as const, [1, a.footR] as const].map(([s, ft]) => (
        <Bend key={s} a={[s * 0.28, 0.45 * sy, 0]} m={[(s * 0.28 + ft[0]) / 2 + s * 0.1, (0.45 + ft[1]) / 2, ft[2] / 2 + 0.2]} b={ft} r={0.15} c={KIT} tip={0.2} />
      ))}
      <group position={[0, 0.25, 0]} rotation={[a.lean, 0, 0]} scale={[sx, sy, sx]}>
        <Bend a={[0, 0.25, -0.4]} m={[0.9 + a.tail * 0.4, 0.1, -0.7]} b={[0.85 + a.tail, 1.15, -0.45]} r={0.14} c={GREY} tipColor={KIT} tip={0.17} />
        <mesh geometry={pear} scale={0.66} castShadow receiveShadow><M color={KIT} /></mesh>
        <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.36, 0.055, 10, 48]} /><M color="#ff5d73" /></mesh>
        <Ball c="#ffd93d" p={[0, 0.7, 0.4]} s={0.11} />
        {([[-1, a.handL], [1, a.handR]] as const).map(([s, h]) => (
          <Bend key={s} a={[s * 0.35, 0.62, 0.1]} m={[(s * 0.35 + h[0]) / 2 + s * 0.3, (0.62 + h[1]) / 2 - 0.1, (0.1 + h[2]) / 2 + 0.15]} b={h} r={0.12} c={KIT} tip={0.17} />
        ))}
        <group position={[0, 1.45, 0.05]} rotation={[a.headNod, 0, a.headTilt]}>
          <Ball c={KIT} s={[0.92, 0.78, 0.8]} />
          <Ball c={GREY} p={[0, 0.3, -0.04]} s={[0.84, 0.54, 0.79]} />
          {[-1, 1].map((s) => (
            <React.Fragment key={s}>
              <group position={[s * 0.55, 0.62, 0]} rotation={[0, 0, -s * (0.45 + a.ear)]}>
                <mesh geometry={cone} position={[0, 0.16, 0]} scale={[1, 1, 0.6]} castShadow><M color={GREY} /></mesh>
                <mesh geometry={cone} position={[0, 0.12, 0.13]} scale={[0.6, 0.7, 0.3]}><M color="#ffb3c0" /></mesh>
              </group>
              <Eye p={[s * 0.36, -0.02, 0.73]} size={0.27} blink={a.blink} happy={a.happy} iris="#2f9bd8" look={a.look} />
              <Ball c="#ff9db0" p={[s * 0.62, -0.28, 0.58]} s={[0.14, 0.08, 0.05]} shadow={false} />
              {[-0.06, 0.1].map((dy) => (
                <mesh key={dy} position={[s * 0.92, -0.26 + dy, 0.5]} rotation={[0, 0, Math.PI / 2 + s * dy * 1.6]}>
                  <cylinderGeometry args={[0.009, 0.009, 0.55, 6]} />
                  <meshBasicMaterial color="#6b6f80" />
                </mesh>
              ))}
            </React.Fragment>
          ))}
          <Ball c="#ff7d95" p={[0, -0.2, 0.8]} s={[0.09, 0.065, 0.06]} shadow={false} />
          <Mouth p={[0, -0.36, 0.77]} open={a.mouth} w={0.8} />
        </group>
      </group>
    </group>
  );
};

// ===================== Công viên =====================
const BRANCH_Y = 5.3;
const Park: React.FC<{f: number; bend: number}> = ({f, bend}) => (
  <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[60, 64]} /><M color="#8fd45a" /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 1.4]} scale={[9, 1.7, 1]} receiveShadow><circleGeometry args={[1, 64]} /><M color="#f2d9a0" /></mesh>
    {[[-16, -24, 9, "#74c24a"], [8, -30, 13, "#66b545"], [24, -22, 8, "#7cca50"]].map(([x, z, r, c], i) => (
      <Ball key={i} c={c as string} p={[x as number, -1, z as number]} s={[r as number, (r as number) * 0.55, 4]} shadow={false} />
    ))}
    {[[-7, 14, -20], [5, 12, -22], [-1, 17, -24], [10, 8.5, -18]].map(([x, y, z], i) => (
      <group key={i} position={[x + Math.sin(f / 90 + i) * 0.8, y, z]}>
        {[[0, 0, 1.3], [1.2, -0.2, 0.95], [-1.2, -0.25, 0.9]].map(([dx, dy, r], k) => (
          <mesh key={k} geometry={ball} position={[dx, dy, 0]} scale={r}><meshBasicMaterial color="#ffffff" /></mesh>
        ))}
      </group>
    ))}
    {/* cây */}
    <Bend a={[3.4, 0, -1.6]} m={[2.7, 3.5, -1.6]} b={[3.1, 7.4, -1.7]} r={0.6} c="#9a6338" />
    <Bend a={[3.0, BRANCH_Y - 0.55, -1.4]} m={[1.6, BRANCH_Y - 0.1, -0.6]} b={[-0.1, BRANCH_Y - 0.35 - bend, 0]} r={0.27} c="#9a6338" tip={0.3} />
    {[[3.0, 8.2, -1.9, 1.9], [1.3, 7.8, -2.2, 1.35], [4.8, 7.4, -1.6, 1.35], [2.6, 9.6, -2, 1.3], [4.4, 9.0, -2.1, 1.1], [-0.55, BRANCH_Y - 0.15, -0.55, 0.5]].map(([x, y, z, r], i) => (
      <Ball key={i} c={i % 2 ? "#4fae4a" : "#62c455"} p={[x + Math.sin(f / 17 + i) * 0.05, y - (i === 5 ? bend : 0), z]} s={r} />
    ))}
    {[[-3.6, -2.2, 1], [-2.6, -2.6, 0.75], [6.2, -3.5, 1.1]].map(([x, z, r], i) => (
      <Ball key={i} c="#55b84c" p={[x, r * 0.45, z]} s={[r, r * 0.75, r]} />
    ))}
    {Array.from({length: 26}, (_, i) => {
      const x = ((i * 53) % 130) / 10 - 6.5, z = ((i * 31) % 70) / 10 - 3 + (i % 2 ? 2.6 : 0);
      if (z > 0 && z < 3.1) return null;
      return (
        <group key={i} position={[x, 0, z]}>
          <Ball c={["#ff6f91", "#ffd93d", "#ffffff", "#b28dff"][i % 4]} p={[0, 0.25 + Math.sin(f / 14 + i) * 0.02, 0]} s={0.13} />
          <Ball c="#ffb703" p={[0, 0.27, 0.11]} s={0.05} />
        </group>
      );
    })}
  </group>
);

const Rig: React.FC<{pos: V3; look: V3}> = ({pos, look}) => {
  const camera = useThree((s) => s.camera);
  camera.position.set(...pos);
  camera.lookAt(...look);
  camera.updateMatrixWorld();
  return null;
};

const Lights: React.FC = () => (
  <>
    <hemisphereLight args={["#dff1ff", "#8fbf5a", 1.35]} />
    <directionalLight position={[-6, 12, 9]} intensity={2.1} color="#fff1cf" castShadow shadow-mapSize={[1536, 1536]}
      shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={12} shadow-camera-bottom={-4} shadow-radius={4} shadow-normalBias={0.04} />
    <directionalLight position={[7, 5, -4]} intensity={0.8} color="#bfe0ff" />
  </>
);
const GL = {toneMapping: THREE.NeutralToneMapping};

const rest = (over: Partial<Act> = {}): Act => ({
  blink: 1, mouth: 0, happy: false, look: [0, 0], stretch: 0, lean: 0, headTilt: 0, headNod: 0, ear: 0, tail: 0,
  handL: [-0.75, 0.35, 0.45], handR: [0.75, 0.35, 0.45], footL: [-0.5, 0.2, 0.25], footR: [0.5, 0.2, 0.25], ...over,
});
const mixP = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ===================== Diễn =====================
export const Scene: React.FC = () => {
  const f = useCurrentFrame();
  const v1 = lineFrame("v1"), v2 = lineFrame("v2"), v3 = lineFrame("v3"), v3e = lineFrame("v3", 0, "end"), v4 = lineFrame("v4");
  // mốc hành động
  const run0 = v2 - 20, stop = v2 + 24;       // Bắp chạy vào rồi thắng gấp
  const jump = v3e + 8, catchT = jump + 20, land = catchT + 10, down = land + 6;
  const c1 = v3e - 36, c2 = v3e - 20, c3 = v3e - 5; // đếm 1, 2, 3

  // ---- Bắp: vị trí ----
  const runP = interpolate(f, [run0, stop], [0, 1], {...clamp, easing: Easing.out(Easing.quad)});
  const running = f >= run0 && f < stop;
  const gait = f * 0.85;
  const hop = running ? Math.abs(Math.sin(gait)) * 0.55 * (1 - sm(f, stop - 10, stop)) : 0;
  const jp = lin(f, jump + 6, land);
  const jumpY = Math.sin(Math.PI * jp) * 1.5;
  const crouch = sm(f, jump - 4, jump + 4) - sm(f, jump + 5, jump + 9); // lấy đà
  const celebrate = f > v4 + 6 ? Math.abs(Math.sin((f - v4 - 6) * 0.22)) : 0;
  const px = interpolate(runP, [0, 1], [-9, -1.15]);
  const py = hop + jumpY + celebrate * 0.6;
  const faceRun = 1 - sm(f, stop - 4, stop + 10);
  const lookUp = sm(f, stop + 8, stop + 18) - sm(f, down, down + 12);
  const pTurn = faceRun * 1.45 + lookUp * 0.45;

  // ---- Bắp: dáng ----
  const open = sm(f, v3 + 6, v3 + 20) - sm(f, down + 10, down + 22);
  const salute = sm(f, v2 + 26, v2 + 34) - sm(f, v3 - 4, v3 + 4);
  const pup = rest({
    blink: blinkAt(f),
    mouth: Math.max(mouthAt(f, "v2"), mouthAt(f, "v3")),
    happy: (f > land && f < down + 26) || f > v4 + 30,
    look: [lookUp * 0.4, lookUp * 0.9],
    stretch: (running ? Math.sin(gait * 2) * 0.09 : 0) + wobble(f, stop, 0.6, 0.17) * -0.22 - crouch * 0.24
      + (jp > 0 && jp < 1 ? Math.cos(Math.PI * jp) ** 2 * 0.16 : 0) + wobble(f, land, 0.65, 0.16) * -0.24 + celebrate * 0.08 - (f > v4 + 6 ? 0.05 : 0),
    lean: (running ? 0.3 : 0) - wobble(f, stop, 0.4, 0.14) * 0.45,
    headTilt: Math.sin(f / 21) * 0.05 + salute * 0.14,
    headNod: -lookUp * 0.34 + wobble(f, stop + 3, 0.5, 0.14) * 0.3,
    ear: (running ? Math.abs(Math.sin(gait - 1.2)) * 0.9 : 0) + wobble(f, stop + 4, 0.6, 0.09) * 0.8 + Math.sin(Math.PI * lin(f, jump + 10, land + 4)) * 0.8 + wobble(f, land + 3, 0.6, 0.1) * 0.6,
    tail: Math.sin(f * (running || f > land ? 0.7 : 0.24)) * (running ? 0.3 : 0.6),
  });
  if (running) {
    pup.footL = [-0.45, 0.25 + Math.max(0, Math.sin(gait)) * 0.55, Math.cos(gait) * 0.75];
    pup.footR = [0.45, 0.25 + Math.max(0, -Math.sin(gait)) * 0.55, -Math.cos(gait) * 0.75];
    pup.handL = [-0.8, 0.7 - Math.cos(gait) * 0.2, -Math.cos(gait) * 0.8 + 0.2];
    pup.handR = [0.8, 0.7 + Math.cos(gait) * 0.2, Math.cos(gait) * 0.8 + 0.2];
  }
  if (jp > 0 && jp < 1) { pup.footL = [-0.6, 0.45, -0.25]; pup.footR = [0.6, 0.35, 0.35]; }
  pup.handR = mixP(pup.handR, [1.05, 2.75, 0.8], salute);
  pup.handL = mixP(pup.handL, [-1.25, 1.95 + Math.sin(f / 7) * 0.05, 0.85], open);
  pup.handR = mixP(pup.handR, [1.25, 1.95 + Math.sin(f / 7) * 0.05, 0.85], open);
  const hug = sm(f, catchT - 4, catchT) - sm(f, down, down + 8);
  pup.handL = mixP(pup.handL, [-0.72, 0.85, 1.35], hug);
  pup.handR = mixP(pup.handR, [0.72, 0.85, 1.35], hug);
  const counting = f >= c1 && f < jump;
  if (counting) pup.handR = [1.15, 2.2 + Math.abs(wobble(f, f >= c3 ? c3 : f >= c2 ? c2 : c1, 0.5, 0.15)) * 0.7, 1.0];
  if (f > v4 + 6) {
    const w = Math.sin((f - v4) * 0.22);
    pup.handL = [-1.3, 2.0 + w * 0.7, 0.4]; pup.handR = [1.3, 2.0 - w * 0.7, 0.4];
  }

  // ---- Mơ ----
  const fall = lin(f, jump + 4, catchT);
  const branchBend = Math.sin(f / 9) * 0.04 + wobble(f, jump + 4, 0.7, 0.07) * 0.5;
  const prep = sm(f, v3e - 6, jump) - sm(f, jump + 2, jump + 6);
  const held = f >= catchT && f < down;
  const free = sm(f, down, down + 12);
  const holdPos: V3 = [px + Math.sin(pTurn) * 0.95, py + 0.3, Math.cos(pTurn) * 1.25];
  const start: V3 = [0.15, BRANCH_Y - 0.16, 0.05];
  let k: V3;
  if (f < jump + 4) k = [start[0], start[1] - branchBend, start[2]];
  else if (f < catchT) k = [start[0] + (holdPos[0] - start[0]) * fall, start[1] + (holdPos[1] - start[1]) * fall + Math.sin(Math.PI * fall) * 0.9, start[2] + (holdPos[2] - start[2]) * fall];
  else if (f < down) k = holdPos;
  else {
    const spot: V3 = [0.75, 0, 0.7];
    k = mixP(holdPos, spot, free);
    k = [k[0], k[1] + Math.sin(Math.PI * free) * 1.0 + (f > v4 + 14 ? Math.abs(Math.sin((f - v4 - 14) * 0.22)) * 0.7 : 0), k[2]];
  }
  const scared = f < jump;
  const tremble = scared && f > v1 && f < v3 ? Math.sin(f * 2.3) * 0.025 : 0;
  const cat = rest({
    blink: blinkAt(f, 31),
    mouth: mouthAt(f, "v1"),
    happy: (f > catchT + 2 && f < down + 30) || f > v4 + 36,
    look: scared ? [-0.3, -0.9] : [-0.5, 0.2],
    stretch: -prep * 0.28 + (fall > 0 && fall < 1 ? 0.22 : 0) + wobble(f, catchT, 0.7, 0.15) * -0.3 + wobble(f, down + 12, 0.7, 0.16) * -0.22,
    lean: scared ? 0.1 + prep * 0.3 : 0,
    headTilt: scared ? Math.sin(f / 13) * 0.14 : Math.sin(f / 16) * 0.07,
    headNod: scared ? 0.22 : f > v4 + 20 ? Math.sin((f - v4) * 0.3) * 0.12 : -0.1,
    ear: scared ? 0.55 - prep * 0.3 : -0.05 + wobble(f, catchT, 0.8, 0.12) * 0.5,
    tail: Math.sin(f * (scared ? 0.16 : 0.4)) * 0.4,
    footL: [-0.34, 0.15, 0.45], footR: [0.34, 0.15, 0.45], handL: [-0.3, 0.25, 0.65], handR: [0.3, 0.25, 0.65],
  });
  if (scared && f > v1 && f < v2) {
    const s = sm(f, v1, v1 + 8);
    cat.handL = mixP(cat.handL, [-0.85, 1.4 + Math.sin(f * 0.7) * 0.25, 0.6], s);
    cat.handR = mixP(cat.handR, [0.85, 1.4 - Math.sin(f * 0.7) * 0.25, 0.6], s);
  }
  if ((fall > 0 && f < catchT) || f > v4 + 14) {
    cat.handL = [-0.95, 1.5, 0.3]; cat.handR = [0.95, 1.5, 0.3];
    if (fall < 1) { cat.footL = [-0.6, -0.05, -0.2]; cat.footR = [0.6, -0.05, -0.2]; }
  }

  // ---- Camera: [khung, vị trí, điểm nhìn] ----
  const keys = [
    [0, 4, 2.2, 17, 0.8, 4.6, 0],
    [v1, -0.4, 3.2, 14, 0.5, 5.2, 0],
    [v1 + 24, -0.6, 5.4, 7.2, 0.2, 6.0, 0],       // cận mèo
    [v2 - 22, 0.2, 5.6, 7.6, 0.2, 5.9, 0],
    [v2, -2.5, 2.5, 15, -1.6, 2.5, 0],             // đón Bắp chạy vào
    [stop + 14, 0.6, 2.2, 10.5, -1.0, 2.3, 0],
    [v3 + 14, -3.5, 3.5, 16, 0.1, 3.7, 0],         // thấy cả cây và cún
    [c1 - 6, -2.8, 3.2, 15.5, 0.0, 3.8, 0],
    [jump + 2, -1.0, 3.6, 14.5, -0.2, 3.9, 0],
    [land + 4, 2.6, 2.8, 11, -0.6, 2.4, 0],
    [v4 + 10, 0.4, 3.0, 12, -0.1, 2.2, 0],
    [v4 + 90, -1.6, 3.6, 13.5, 0, 2.5, 0],
  ];
  const cam = keys[0].slice(1).map((_, i) => interpolate(f, keys.map((q) => q[0]), keys.map((q) => q[i + 1]), io));
  const shake = wobble(f, land, 1.3, 0.2) * 0.16;

  const num = f >= c3 ? "3!" : f >= c2 ? "2" : "1";
  const numAt = f >= c3 ? c3 : f >= c2 ? c2 : c1;
  return (
    <DoodleCanvas watermarkFill="#1c3a1a">
      <foreignObject x={0} y={0} width={720} height={1280}>
        <ThreeCanvas width={720} height={1280} camera={{fov: 40}} shadows="soft" gl={GL}>
          <color attach="background" args={["#8fd6ff"]} />
          <fog attach="fog" args={["#b9e6ff", 30, 70]} />
          <Rig pos={[cam[0], cam[1] + shake, cam[2]]} look={[cam[3], cam[4] + shake, cam[5]]} />
          <Lights />
          <Park f={f} bend={branchBend} />
          {/* bụi khi thắng gấp và đáp đất */}
          {([[stop - 8, px - 0.9], [land, px]] as const).map(([t, x], n) => f >= t && f < t + 20 ? [0, 1, 2, 3, 4, 5].map((i) => {
            const q = (f - t) / 20, d = (i - 2.5) * 0.45;
            return <Ball key={`${n}-${i}`} c="#fff3d6" p={[x + d * (0.6 + q * 1.6), 0.2 + q * 0.7 * (i % 3), 0.4 + (i % 2) * 0.4]} s={(1 - q) * (0.3 + (i % 3) * 0.08)} shadow={false} />;
          }) : null)}
          <group position={[px, py, 0]} rotation={[0, pTurn, 0]}><Pup {...pup} /></group>
          <group position={[k[0] + tremble, k[1], k[2]]} rotation={[0, held ? pTurn : -0.2 * (1 - free) - 0.25 * free, 0]} scale={0.82}><Kitten {...cat} /></group>
        </ThreeCanvas>
      </foreignObject>
      {f > v1 && f < v2 - 14 ? <g transform={`translate(560 280) scale(${popIn(f, v1 + 4, 9)})`}><HandText x={0} y={Math.sin(f / 4) * 6} size={74} fill="#e63946" rot={8}>Cứu!</HandText></g> : null}
      {f >= stop - 8 && f < stop + 16 ? <g transform={`translate(190 800) scale(${popIn(f, stop - 8, 7)})`}><HandText x={0} y={0} size={60} fill="#7a4a1e" rot={-10}>KÉÉÉT!</HandText></g> : null}
      {f >= c1 && f < jump + 6 ? <g transform={`translate(190 330) scale(${popIn(f, numAt, 8) * (f >= c3 ? 1.3 : 1)})`}><HandText x={0} y={0} size={150} fill="#ff5d3d">{num}</HandText></g> : null}
      {f > v4 ? (
        <g>
          {Array.from({length: 28}, (_, i) => {
            const t = (f - v4 + i * 7) % 70, x = (i * 137) % 700 + 10 + Math.sin(t / 8 + i) * 18;
            return <rect key={i} x={x} y={-20 + t * (13 + (i % 4) * 2)} width={14} height={22} rx={4} fill={["#ff5d73", "#ffd93d", "#2f7de1", "#8fd45a"][i % 4]} transform={`rotate(${t * 9 + i * 40} ${x} ${-20 + t * (13 + (i % 4) * 2)})`} opacity={fade(f, v4, v4 + 8)} />;
          })}
          <g transform={`translate(360 260) scale(${popIn(f, v4, 12)})`}><HandText x={0} y={0} size={104} fill="#e63946" rot={-4}>Giỏi quá!</HandText></g>
        </g>
      ) : null}
      {f > catchT && f < v4 ? [0, 1, 2].map((i) => <Heart key={i} x={230 + i * 140} y={520 - (f - catchT) * 3 - i * 30} s={0.8 * popIn(f, catchT + i * 4)} op={1 - lin(f, catchT + 30, catchT + 50)} />) : null}
      {f > land - 2 && f < land + 22 ? [0, 1, 2, 3].map((i) => <Star key={i} x={[100, 620, 130, 600][i]} y={[520, 480, 800, 820][i]} s={0.5 * popIn(f, land - 2 + i * 2)} rot={f * 4} />) : null}
    </DoodleCanvas>
  );
};

export const CoverArt: React.FC = () => {
  const f = useCurrentFrame();
  const wave = Math.sin(f * 0.3);
  return (
    <foreignObject x={40} y={665} width={640} height={600}>
      <ThreeCanvas width={640} height={600} camera={{fov: 30}} shadows="soft" gl={GL}>
        <Rig pos={[Math.sin(f / 40 - 0.7) * 2.2, 2.7, 9.4]} look={[0.1, 1.85, 0]} />
        <Lights />
        <group position={[-0.95, Math.abs(Math.sin(f * 0.16)) * 0.2, 0]} rotation={[0, 0.2, 0]}>
          <Pup {...rest({blink: blinkAt(f, 10), mouth: 0.6, tail: wave * 0.6, ear: wave * 0.1, headTilt: 0.1, handR: [1.0, 2.5 + wave * 0.2, 0.8]})} />
        </group>
        <group position={[1.35, 0.1, 0.4]} rotation={[0, -0.25, 0]} scale={0.85}>
          <Kitten {...rest({blink: blinkAt(f, 40), ear: 0.4, headTilt: -0.15, look: [-0.5, 0.4], footL: [-0.34, 0.15, 0.45], footR: [0.34, 0.15, 0.45], handL: [-0.3, 0.3, 0.65], handR: [0.3, 0.3, 0.65]})} />
        </group>
      </ThreeCanvas>
    </foreignObject>
  );
};
