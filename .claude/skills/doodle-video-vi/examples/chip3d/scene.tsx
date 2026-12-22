import React, {useMemo} from "react";
import {interpolate, Easing, useCurrentFrame} from "remotion";
import {ThreeCanvas} from "@remotion/three";
import * as THREE from "three";
import {useThree} from "@react-three/fiber";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {DoodleCanvas, HandText, Heart, INK, PAPER, clamp, popIn, fade} from "../doodle-kit";
import {lineFrame} from "../timeline";

// ===== Vật liệu toon + viền tay (viền ngoằn nghèo tĩnh, không nhấp nháy) =====
const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([170, 170, 170, 255, 225, 225, 225, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const hull = (g: THREE.BufferGeometry, width: number) => {
  const h = g.clone();
  const p = h.attributes.position, n = h.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const w = width * (1 + 0.45 * Math.sin(x * 9 + y * 7) * Math.sin(y * 11 + z * 8));
    p.setXYZ(i, x + n.getX(i) * w, y + n.getY(i) * w, z + n.getZ(i) * w);
  }
  return h;
};

type V3 = [number, number, number];
const Toon: React.FC<{
  geo: THREE.BufferGeometry; color: string; line?: number;
  position?: V3; rotation?: V3; scale?: V3; shade?: boolean;
}> = ({geo, color, line = 0.035, position, rotation, scale, shade = true}) => {
  const outline = useMemo(() => (line ? hull(geo, line) : null), [geo, line]);
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={geo}>
        {shade ? <meshToonMaterial color={color} gradientMap={ramp} /> : <meshBasicMaterial color={color} />}
      </mesh>
      {outline ? (
        <mesh geometry={outline}>
          <meshBasicMaterial color={INK} side={THREE.BackSide} />
        </mesh>
      ) : null}
    </group>
  );
};

const ball = new THREE.SphereGeometry(1, 40, 28);
const smallBall = new THREE.SphereGeometry(1, 20, 14);

// ===== Mặt: vẽ 2D lên canvas rồi dán lên đầu 3D =====
type Mood = "sleep" | "open" | "wow" | "happy";
const faces: Record<string, THREE.Texture> = {};
const face = (mood: Mood) => {
  if (faces[mood]) return faces[mood];
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.lineCap = g.lineJoin = "round";
  const stroke = (w: number, fn: () => void, col = INK) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); fn(); g.stroke(); };
  const dot = (x: number, y: number, rx: number, ry: number, col: string) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  dot(100, 305, 48, 30, "rgba(255,120,150,.55)");
  dot(412, 305, 48, 30, "rgba(255,120,150,.55)");
  for (const x of [170, 342]) {
    if (mood === "sleep") stroke(14, () => { g.moveTo(x - 38, 232); g.quadraticCurveTo(x, 266, x + 38, 232); });
    else if (mood === "happy") stroke(15, () => { g.moveTo(x - 38, 252); g.quadraticCurveTo(x, 198, x + 38, 252); });
    else {
      const r = mood === "wow" ? 46 : 36;
      dot(x, 232, r, r * 1.12, INK);
      dot(x + 12, 215, r * 0.33, r * 0.33, "#fff");
      dot(x - 14, 252, r * 0.16, r * 0.16, "#fff");
    }
  }
  dot(256, 288, 18, 13, "#e8637f");
  if (mood === "happy" || mood === "wow") {
    g.fillStyle = "#c2415c"; g.beginPath(); g.ellipse(256, 345, 30, mood === "wow" ? 36 : 28, 0, 0, Math.PI * 2); g.fill();
    stroke(9, () => g.ellipse(256, 345, 30, mood === "wow" ? 36 : 28, 0, 0, Math.PI * 2));
  } else stroke(10, () => { g.moveTo(218, 322); g.quadraticCurveTo(237, 346, 256, 312); g.quadraticCurveTo(275, 346, 294, 322); });
  for (const s of [-1, 1]) for (const dy of [-12, 22])
    stroke(6, () => { g.moveTo(256 + s * 170, 310 + dy); g.quadraticCurveTo(256 + s * 205, 306 + dy * 1.4, 256 + s * 248, 298 + dy * 2); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (faces[mood] = t);
};
// miếng cầu phía trước để dán mặt
const facePatch = new THREE.SphereGeometry(1.012, 48, 32, Math.PI / 2 - 1.0, 2.0, Math.PI / 2 - 0.85, 1.85);

// ===== Chíp =====
const Chip: React.FC<{mood: Mood; wave?: number; run?: number; breathe?: number}> = ({mood, wave = 0, run = 0, breathe = 0}) => (
  <group scale={[1 + breathe * 0.025, 1 - breathe * 0.025, 1]}>
    {[-1, 1].map((s) => (
      <group key={s}>
        <Toon geo={smallBall} color="#f2b766" position={[s * 0.68, 1.82, -0.05]} scale={[0.34, 0.36, 0.2]} />
        <Toon geo={smallBall} color="#ffb3bd" line={0} position={[s * 0.68, 1.81, 0.15]} scale={[0.19, 0.21, 0.08]} />
      </group>
    ))}
    <group position={[0, 0.98, 0]} scale={[1.08, 0.98, 0.95]}>
      <Toon geo={ball} color="#ffe2a8" />
      {/* mảng lông cam trên đỉnh và bụng trắng */}
      <mesh scale={1.004}>
        <sphereGeometry args={[1, 40, 16, 0, Math.PI * 2, 0, 0.66]} />
        <meshToonMaterial color="#f2b766" gradientMap={ramp} />
      </mesh>
      <mesh position={[0, -0.33, 0.4]} scale={[0.66, 0.6, 0.63]} geometry={ball}>
        <meshToonMaterial color="#fff8ea" gradientMap={ramp} />
      </mesh>
      <mesh geometry={facePatch} scale={1.04} renderOrder={2}>
        <meshBasicMaterial map={face(mood)} transparent depthWrite={false} />
      </mesh>
    </group>
    {[-1, 1].map((s) => {
      const up = s === 1 ? wave : 0;
      const step = Math.sin(run + (s === 1 ? 0 : Math.PI)) * (run ? 0.28 : 0);
      return (
        <group key={s}>
          <Toon geo={smallBall} color="#fff8ea"
            position={[s * (0.34 + up * 0.72), 0.55 + up * 0.55 + step * 0.4, 1.0 - up * 0.2 + step * 0.3]}
            scale={[0.19, 0.17, 0.17]} />
          <Toon geo={smallBall} color="#ffb3bd" position={[s * 0.48 + step * s * 0.3, 0.08 + Math.max(0, -step) * 0.5, 0.55 - step]} scale={[0.27, 0.14, 0.33]} />
        </group>
      );
    })}
  </group>
);

// ===== Cậu bé Bin (chibi, có khớp vai/hông) =====
type Face = "open" | "closed" | "angry" | "happy";
const bfaces: Record<string, THREE.Texture> = {};
const boyFace = (mood: Face) => {
  if (bfaces[mood]) return bfaces[mood];
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.lineCap = g.lineJoin = "round";
  const stroke = (w: number, fn: () => void, col = INK) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); fn(); g.stroke(); };
  const oval = (x: number, y: number, rx: number, ry: number, col: string) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  oval(112, 322, 42, 24, "rgba(255,110,110,.45)");
  oval(400, 322, 42, 24, "rgba(255,110,110,.45)");
  for (const s of [-1, 1]) {
    const x = 256 + s * 92;
    if (mood === "closed") stroke(13, () => { g.moveTo(x - 36, 262); g.quadraticCurveTo(x, 292, x + 36, 262); });
    else if (mood === "happy") stroke(14, () => { g.moveTo(x - 36, 272); g.quadraticCurveTo(x, 222, x + 36, 272); });
    else {
      oval(x, 262, 30, mood === "angry" ? 30 : 42, INK);
      oval(x + 10, 248, 10, 11, "#fff");
    }
    // lông mày: cau lại khi bực
    const tilt = mood === "angry" ? 30 : -6;
    stroke(13, () => { g.moveTo(x + s * 36, 196 - tilt / 2); g.lineTo(x - s * 34, 196 + tilt / 2); }, "#4a2f22");
  }
  if (mood === "happy") { oval(256, 358, 40, 30, "#b8354f"); stroke(9, () => g.ellipse(256, 358, 40, 30, 0, 0, Math.PI * 2)); }
  else if (mood === "angry") { oval(256, 370, 30, 34, "#7a2338"); stroke(9, () => g.ellipse(256, 370, 30, 34, 0, 0, Math.PI * 2)); }
  else stroke(11, () => { g.moveTo(228, 356); g.quadraticCurveTo(256, 378, 284, 356); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (bfaces[mood] = t);
};

const limb = new THREE.CapsuleGeometry(0.2, 0.55, 8, 16);
const legGeo = new THREE.CapsuleGeometry(0.23, 0.45, 8, 16);
const torso = new THREE.CylinderGeometry(0.45, 0.72, 1.25, 28);
const hairCap = new THREE.SphereGeometry(1.08, 40, 20, 0, Math.PI * 2, 0, 1.25);
const hairBack = new THREE.SphereGeometry(1.07, 40, 20, Math.PI, Math.PI, 0, 2.15);
const tuft = new THREE.ConeGeometry(0.27, 0.7, 14);
const SKIN = "#ffd9bd", HAIR = "#5a3a2a", SHIRT = "#5b9be0";

type Pose = {face: Face; lie: number; sit: number; swing: number; armL: V3; armR: V3; nod: number; shake: number; noLegs?: boolean};
const Arm: React.FC<{side: number; rot: V3}> = ({side, rot}) => (
  <group position={[side * 0.52, 1.05, 0]} rotation={rot}>
    <Toon geo={limb} color={SHIRT} position={[side * 0.04, -0.4, 0]} />
    <Toon geo={smallBall} color={SKIN} position={[side * 0.04, -0.93, 0]} scale={[0.22, 0.22, 0.22]} />
  </group>
);
const Boy: React.FC<Pose> = (p) => (
  <group position={[0, 1.0, 0]}>
    {!p.noLegs && [-1, 1].map((s) => (
      <group key={s} position={[s * 0.3, 0, 0]} rotation={[-Math.PI / 2 * Math.max(p.sit, p.lie) + s * p.swing, 0, 0]}>
        <Toon geo={legGeo} color="#3d4a6b" position={[0, -0.42, 0]} />
        <Toon geo={smallBall} color="#e8604c" position={[0, -0.86, 0.12]} scale={[0.27, 0.18, 0.4]} />
      </group>
    ))}
    <group rotation={[(-Math.PI / 2) * p.lie, 0, 0]}>
      <Toon geo={torso} color={SHIRT} position={[0, 0.62, 0]} />
      <Arm side={-1} rot={p.armL} />
      <Arm side={1} rot={p.armR} />
      <group position={[0, 2.15, 0]} rotation={[p.nod, p.shake, 0]}>
        <Toon geo={ball} color={SKIN} />
        {[-1, 1].map((s) => <Toon key={s} geo={smallBall} color={SKIN} position={[s * 0.99, -0.12, 0]} scale={[0.17, 0.24, 0.13]} />)}
        <mesh geometry={facePatch} scale={1.005} renderOrder={2}>
          <meshBasicMaterial map={boyFace(p.face)} transparent depthWrite={false} />
        </mesh>
        <Toon geo={hairCap} color={HAIR} rotation={[-0.42, 0, 0]} />
        <Toon geo={hairBack} color={HAIR} />
        {[[-0.62, 0.7, 0.72, 2.6], [-0.2, 0.83, 0.85, 2.95], [0.25, 0.82, 0.84, -2.9], [0.66, 0.66, 0.7, -2.55]].map(([x, y, z, r], i) => (
          <Toon key={i} geo={tuft} color={HAIR} line={0.025} position={[x, y, z]} rotation={[0.45, 0, r]} scale={[1, 1, 0.45]} />
        ))}
        <Toon geo={tuft} color={HAIR} position={[0.15, 1.22, -0.1]} rotation={[0.2, 0, -0.7]} scale={[0.7, 0.8, 0.7]} />
      </group>
    </group>
  </group>
);

// ===== Bánh xe =====
const rim = new THREE.TorusGeometry(1.15, 0.075, 14, 64);
const spoke = new THREE.CylinderGeometry(0.03, 0.03, 2.25, 10);
const post = new THREE.CylinderGeometry(0.07, 0.1, 1.45, 12);
const Wheel: React.FC<{spin: number}> = ({spin}) => (
  <group>
    <group position={[0, 1.27, -0.45]} rotation={[0, 0, -spin]}>
      <Toon geo={rim} color="#c98f66" line={0.028} />
      {[0, 1, 2, 3].map((i) => <Toon key={i} geo={spoke} color="#e3b48c" line={0.018} rotation={[0, 0, (i * Math.PI) / 4]} />)}
    </group>
    <group position={[0, 1.27, 0.55]} rotation={[0, 0, -spin]}>
      <Toon geo={rim} color="#c98f66" line={0.028} />
    </group>
    {[-1, 1].map((s) => <Toon key={s} geo={post} color="#8ecae6" line={0.025} position={[s * 0.33, 0.62, -0.62]} rotation={[0, 0, s * 0.45]} />)}
    <Toon geo={smallBall} color="#ff8fab" position={[0, 1.27, -0.5]} scale={[0.15, 0.15, 0.15]} />
  </group>
);

// ===== Căn phòng =====
const box = (w: number, h: number, d: number, r = 0.12) => new RoundedBoxGeometry(w, h, d, 3, r);
const bedBase = box(3.3, 0.7, 5.2), headboard = box(3.5, 2.1, 0.3), pillow = box(2.3, 0.45, 1.2, 0.2), blanket = box(3.4, 0.55, 2.9, 0.24);
const winFrame = box(3.1, 2.8, 0.14, 0.06), winGlass = box(2.75, 2.45, 0.16, 0.04), winBarV = box(0.13, 2.5, 0.2, 0.04), winBarH = box(2.8, 0.13, 0.2, 0.04);
const shelf = box(2.6, 0.18, 0.7, 0.05), book = box(0.26, 0.85, 0.5, 0.04), plate = box(0.55, 0.75, 0.12, 0.05), rocker = box(0.22, 0.34, 0.14, 0.05);
const rug = new THREE.CylinderGeometry(2.1, 2.15, 0.08, 56);
const cord = new THREE.CylinderGeometry(0.025, 0.025, 5, 8);
const shadeGeo = new THREE.CylinderGeometry(0.3, 0.95, 0.75, 32);
const pot = new THREE.CylinderGeometry(0.45, 0.32, 0.7, 24);
const seed = new THREE.SphereGeometry(1, 14, 10);
const mix = (a: string, b: string, t: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

const Room: React.FC<{night: number}> = ({night}) => (
  <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 4]}>
      <planeGeometry args={[60, 40]} />
      <meshToonMaterial color="#e9c394" gradientMap={ramp} />
    </mesh>
    {Array.from({length: 17}, (_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[-16 + i * 2, 0.004, 4]}>
        <planeGeometry args={[0.05, 40]} />
        <meshBasicMaterial color="#b98d62" />
      </mesh>
    ))}
    <mesh position={[0, 10, -6]}>
      <planeGeometry args={[60, 20]} />
      <meshToonMaterial color="#fbe7c4" gradientMap={ramp} />
    </mesh>
    <mesh position={[-7.2, 10, 4]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[20, 20]} />
      <meshToonMaterial color="#f3d8ad" gradientMap={ramp} />
    </mesh>
    <mesh position={[0, 0.08, -5.97]}><boxGeometry args={[60, 0.16, 0.05]} /><meshBasicMaterial color={INK} /></mesh>
    <mesh position={[-7.17, 0.08, 4]}><boxGeometry args={[0.05, 0.16, 20]} /><meshBasicMaterial color={INK} /></mesh>
    {/* cửa sổ: ngày có mặt trời, đêm có trăng */}
    <group position={[2.4, 4.6, -5.9]}>
      <Toon geo={winFrame} color="#fff" />
      <Toon geo={winGlass} color={mix("#9fd8ff", "#26305c", night)} line={0} shade={false} position={[0, 0, 0.03]} />
      <Toon geo={ball} color={night > 0.5 ? "#fff1a8" : "#ffd93d"} line={0.08} shade={false} position={[0.65, 0.55, 0.12]} scale={[0.36, 0.36, 0.05]} />
      {night > 0.5 ? <Toon geo={ball} color="#26305c" line={0} shade={false} position={[0.83, 0.68, 0.17]} scale={[0.3, 0.3, 0.03]} /> : null}
      <Toon geo={winBarV} color="#fff" line={0.025} position={[0, 0, 0.1]} />
      <Toon geo={winBarH} color="#fff" line={0.025} position={[0, 0, 0.1]} />
    </group>
    <group position={[-0.55, 2.7, -5.9]}>
      <Toon geo={plate} color="#fff" />
      <Toon geo={rocker} color="#e8604c" position={[0, 0, 0.12]} rotation={[night > 0.5 ? 0.35 : -0.35, 0, 0]} />
    </group>
    <group position={[-4.4, 5.6, -5.6]}>
      <Toon geo={shelf} color="#c98f66" />
      {["#e8604c", "#5b9be0", "#9bd47a", "#ffd93d"].map((c, i) => <Toon key={c} geo={book} color={c} position={[-0.8 + i * 0.35, 0.52, 0]} rotation={[0, 0, i === 3 ? 0.25 : 0]} />)}
    </group>
    <group position={[5.6, 0, -4.6]}>
      <Toon geo={pot} color="#e8855c" position={[0, 0.35, 0]} />
      {[[0, 1.35, 0, 0.55], [-0.4, 1.0, 0.1, 0.4], [0.42, 1.05, 0, 0.42]].map(([x, y, z, r], i) => <Toon key={i} geo={ball} color="#7cc46a" position={[x, y, z]} scale={[r, r * 1.15, r]} />)}
    </group>
    <group position={[-4.6, 0, -3.3]}>
      <Toon geo={bedBase} color="#c98f66" position={[0, 0.4, 0]} />
      <Toon geo={headboard} color="#b47a52" position={[0, 1.05, -2.5]} />
      <Toon geo={pillow} color="#fff" position={[0, 0.98, -1.75]} />
    </group>
    <Toon geo={rug} color="#ffb3bd" position={[2.1, 0.05, -0.8]} />
    {[[0.7, 0.3], [0.95, -0.15], [0.45, -0.3]].map(([x, z], i) => <Toon key={i} geo={seed} color="#d99a4e" line={0.015} position={[x, 0.16, z]} rotation={[0, i, 0.3]} scale={[0.14, 0.08, 0.09]} />)}
    <group position={[0, 7.4, -2.5]}>
      <Toon geo={cord} color={INK} line={0} position={[0, 2.8, 0]} />
      <Toon geo={shadeGeo} color="#ffd93d" />
      <Toon geo={smallBall} color={night > 0.5 ? "#77779a" : "#fff6b0"} shade={false} position={[0, -0.45, 0]} scale={[0.32, 0.32, 0.32]} />
    </group>
  </group>
);

const Shadow: React.FC<{x: number; z: number; r: number}> = ({x, z, r}) => (
  <mesh position={[x, 0.11, z]} rotation={[-Math.PI / 2, 0, 0]}>
    <circleGeometry args={[r, 32]} />
    <meshBasicMaterial color="#5a3a20" transparent opacity={0.22} depthWrite={false} />
  </mesh>
);

/** Đặt camera trực tiếp mỗi khung hình (Remotion render theo từng khung nên không dùng useFrame). */
const Rig: React.FC<{pos: V3; look: V3}> = ({pos, look}) => {
  const camera = useThree((s) => s.camera);
  camera.position.set(...pos);
  camera.lookAt(...look);
  camera.updateMatrixWorld();
  return null;
};

// ===== Diễn xuất theo thời gian =====
const io = {...clamp, easing: Easing.inOut(Easing.quad)};
/** Nội suy theo danh sách mốc [khung, giá trị...]. */
const track = (f: number, keys: number[][]) =>
  keys[0].slice(1).map((_, i) => interpolate(f, keys.map((k) => k[0]), keys.map((k) => k[i + 1]), io));

export const Scene: React.FC = () => {
  const f = useCurrentFrame();
  const v1 = lineFrame("v1"), v2 = lineFrame("v2"), v3 = lineFrame("v3"), v4 = lineFrame("v4"), v5 = lineFrame("v5");
  const v5e = lineFrame("v5", 0, "end");
  const off = v2 + 36;      // bấm công tắc
  const inBed = off + 36;   // đã nằm lên giường
  const wake = v4 + 54;     // bật dậy
  const night = interpolate(f, [off, off + 4, v5 - 12, v5 + 12], [0, 1, 1, 0], clamp);
  const sm = (a: number, b: number) => interpolate(f, [a, b], [0, 1], io);

  // --- Bin: vị trí x, z, hướng quay
  const BED: [number, number] = [-4.6, -3.4];
  const [bx, bz] = track(f, [
    [0, -2.8, 0.8], [v2, -2.8, 0.8], [off - 4, -0.75, -4.7], [off + 8, -0.75, -4.7], [inBed - 6, -3.6, -2.6], [inBed, ...BED],
    [wake + 30, ...BED], [v5 + 6, -2.6, -1.4], [v5 + 36, 0.1, 0.2],
  ]);
  const [heading] = track(f, [
    [0, 0.7], [v2, 0.7], [v2 + 8, 2.7], [off - 4, Math.PI], [off + 6, Math.PI], [off + 14, 5.3], [inBed - 8, 5.3], [inBed, Math.PI * 2],
    [wake + 14, Math.PI * 2], [wake + 30, Math.PI * 2 + 0.9], [v5 + 24, Math.PI * 2 + 1.25], [v5 + 36, Math.PI * 2 + 1.1], [v5 + 62, Math.PI * 2 + 0.05],
  ]);
  const walking = (f > v2 + 4 && f < off - 4) || (f > off + 10 && f < inBed - 4) || (f > wake + 18 && f < v5 + 36);
  const step = walking ? Math.sin(f * 0.55) : 0;
  const onBed = sm(inBed - 8, inBed) - sm(wake + 14, wake + 26);
  const lie = sm(inBed - 2, inBed + 14) - sm(wake, wake + 7);
  const crouch = sm(v5 + 36, v5 + 46) - sm(v5 + 50, v5 + 64);
  const hold = sm(v5 + 40, v5 + 50);
  const press = sm(off - 10, off) - sm(off + 4, off + 12);
  const cover = sm(wake + 2, wake + 9) - sm(wake + 24, wake + 34);
  const wave = f < v2 ? sm(v1 + 4, v1 + 14) - sm(v1 + 34, v1 + 44) : 0;

  let armL: V3 = [step * 0.5, 0, -0.12], armR: V3 = [-step * 0.5, 0, 0.12];
  const blend = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  armR = blend(armR, [0, 0, 2.55 + Math.sin(f * 0.6) * 0.35], wave);
  armR = blend(armR, [-1.75, 0, 0.1], press);
  armL = blend(armL, [-0.2, 0, -2.55], cover);
  armR = blend(armR, [-0.2, 0, 2.55], cover);
  armL = blend(armL, [-1.25, 0, 0.3], hold);
  armR = blend(armR, [-1.25, 0, -0.3], hold);

  const pose: Pose = {
    face: f > v5 + 44 ? "happy" : f > wake && f < v5 + 20 ? "angry" : lie > 0.5 ? "closed" : "open",
    lie, sit: onBed, swing: step * 0.6, armL, armR,
    nod: crouch * 0.35 + (hold > 0.9 ? 0.18 : 0),
    shake: f > wake + 8 && f < wake + 28 ? Math.sin((f - wake) * 0.8) * 0.28 : 0,
  };
  const joy = f > v5e - 6 ? Math.abs(Math.sin((f - v5e + 6) * 0.2)) * 0.45 : 0;
  const boyY = onBed * 0.05 + (walking ? Math.abs(Math.cos(f * 0.55)) * 0.12 : 0) - crouch * 0.55 + joy;

  // --- Chíp: ngủ → nhảy lên bánh xe → được bế
  const WX = 2.6, WZ = -1.0;
  const hopA = v3 + 24, hopB = hopA + 20;
  const hp = sm(hopA, hopB);
  let cx = 1.35 + (WX - 1.35) * hp, cz = 0.5 + (WZ + 0.05 - 0.5) * hp;
  let cy = 0.1 + hp * 0.14 + Math.sin(Math.PI * hp) * 1.1;
  const running = f > hopB && f < v5 + 14;
  if (running) cy += Math.abs(Math.sin(f * 0.8)) * 0.09;
  const stop = sm(v5 + 14, v5 + 30); // ra khỏi bánh xe
  cx += (1.2 - WX) * stop; cz += (0.55 - WZ) * stop; cy += Math.sin(Math.PI * stop) * 0.7 - 0.14 * stop;
  const lift = sm(v5 + 42, v5 + 56);
  const handX = bx + Math.sin(heading) * 1.05, handZ = bz + Math.cos(heading) * 1.05;
  cx += (handX - cx) * lift; cz += (handZ - cz) * lift; cy += (boyY + 1.25 - cy) * lift;
  const mood: Mood = lift > 0.5 ? "happy" : f < off + 12 ? "sleep" : f < hopA ? "wow" : running ? "happy" : "open";
  const t = Math.max(0, Math.min(f, v5 + 14) - hopB);
  const spin = t < 30 ? (t * t) / 130 : 6.9 + (t - 30) * 0.46;

  // --- Camera: [khung, vị trí xyz, điểm nhìn xyz]
  const cam = track(f, [
    [0, 9, 8.5, 17, -0.5, 2.0, -1],
    [v1, 0.4, 5.0, 19, -0.9, 2.0, -0.8],
    [v1 + 50, 3.6, 2.3, 7.4, 0.9, 1.1, 0],      // cận cảnh Chíp ngủ
    [v2 - 6, -1.2, 2.6, 8.2, 0.9, 1.1, 0],
    [v2 + 14, 4.8, 4.2, 9.5, -1.4, 2.3, -3],    // theo Bin ra công tắc
    [off + 8, 2.6, 3.8, 8.0, -1.0, 2.6, -4.6],
    [inBed + 14, 3.5, 7.0, 10.5, -3.0, 1.4, -2.8],
    [v3, 6.5, 4.5, 11, 0.8, 1.4, -1],
    [hopB + 6, 2.6, 1.7, 7.0, 2.4, 1.25, -0.6],
    [hopB + 50, 8.6, 2.4, 3.8, 2.5, 1.25, -0.8], // lượn sang bên bánh xe
    [v4, -0.8, 2.2, 7.6, 2.3, 1.3, -0.8],
    [v4 + 36, 0.6, 5.6, 5.4, -4.4, 1.6, -3.6],  // Bin đang ngủ
    [wake + 4, -1.2, 3.8, 3.4, -4.6, 2.4, -3.6], // dí sát mặt khi bật dậy
    [wake + 24, -0.6, 4.0, 4.0, -4.5, 2.4, -3.4],
    [v5 + 10, 4.0, 5.0, 14, -0.5, 1.6, -0.8],
    [v5 + 48, -4.5, 3.4, 10, 0.3, 1.7, 0.2],
    [v5e + 6, 1.2, 3.0, 10.5, 0.2, 2.2, 0.3],
    [v5e + 70, 3.6, 3.8, 12, 0.1, 2.2, 0.2],
  ]);
  const title = f >= off + 6 && f < v4 ? "Ban đêm" : "";
  return (
    <DoodleCanvas watermarkFill={night > 0.5 ? PAPER : INK}>
      <foreignObject x={0} y={0} width={720} height={1280}>
        <ThreeCanvas width={720} height={1280} camera={{fov: 40}} flat>
          <color attach="background" args={[mix("#fbe7c4", "#3a406b", night)]} />
          <Rig pos={[cam[0], cam[1], cam[2]]} look={[cam[3], cam[4], cam[5]]} />
          <ambientLight intensity={2.0 - night * 0.35} color={mix("#ffffff", "#bcc4ff", night)} />
          <directionalLight position={[5, 9, 7]} intensity={1.15 - night * 0.15} color={mix("#fff3dc", "#d3dcff", night)} />
          <Room night={night} />
          <Shadow x={WX} z={WZ} r={1.1} />
          <group position={[WX, 0.08, WZ]}><Wheel spin={spin} /></group>
          {lift < 0.5 ? <Shadow x={cx} z={cz} r={0.55} /> : null}
          <group position={[cx, cy, cz]} scale={0.55} rotation={[0, lift > 0 ? heading * lift : 0, 0]}>
            <Chip mood={mood} run={running ? f * 0.8 : 0} breathe={mood === "sleep" ? Math.sin(f / 9) : 0} wave={f > v5e ? 0.7 + Math.sin(f * 0.45) * 0.3 : 0} />
          </group>
          {onBed < 0.5 ? <Shadow x={bx} z={bz} r={0.8} /> : null}
          <group position={[bx, boyY, bz]} rotation={[0, heading, 0]}><Boy {...pose} noLegs={f > inBed + 4 && f < wake + 16} /></group>
          {/* chăn đắp khi nằm */}
          {f > inBed + 4 && f < wake + 16 ? <Toon geo={blanket} color="#8ecae6" position={[-4.6, 1.15 + Math.sin(f / 12) * 0.02, -1.9]} /> : <Toon geo={blanket} color="#8ecae6" position={[-4.6, 0.85, -1.45]} scale={[1, 0.6, 0.75]} />}
        </ThreeCanvas>
      </foreignObject>
      {title ? (
        <g transform={`translate(360 215) scale(${popIn(f, off + 6, 10)})`}>
          <HandText x={0} y={0} size={72} fill={PAPER} rot={-2}>{title}</HandText>
        </g>
      ) : null}
      {running && f < wake ? [[150, 330, -12], [570, 420, 10], [250, 870, -8]].map(([tx, ty, r], i) => (
        <g key={i} transform={`translate(${tx} ${ty}) scale(${popIn(f, hopB + 6 + i * 9, 8)})`}>
          <HandText x={0} y={Math.sin(f * 0.5 + i) * 6} size={50} rot={r} fill="#ffd93d">xoẹt!</HandText>
        </g>
      )) : null}
      {f > wake + 6 && f < wake + 45 ? (
        <g transform={`translate(360 185) scale(${popIn(f, wake + 6, 8)})`}>
          <HandText x={0} y={0} size={96} fill="#ff6b6b" rot={-6}>Ồn quá!</HandText>
        </g>
      ) : null}
      {f > v5 + 56 ? [0, 1, 2, 3, 4].map((i) => {
        const p = ((f - v5 + i * 13) % 55) / 55;
        return <Heart key={i} x={90 + i * 135 + Math.sin(p * 6 + i) * 15} y={470 - p * 250 + (i % 2) * 50} s={0.7} op={fade(p, 0, 0.2) * (1 - p)} />;
      }) : null}
    </DoodleCanvas>
  );
};

export const CoverArt: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <foreignObject x={60} y={590} width={600} height={580}>
      <ThreeCanvas width={600} height={580} camera={{fov: 30}} flat>
        <Rig pos={[Math.sin(f / 40 - 0.6) * 3.6, 3.2, 8.8]} look={[0, 2.05, 0]} />
        <ambientLight intensity={1.9} />
        <directionalLight position={[4, 6, 8]} intensity={1.2} color="#fff3dc" />
        <Boy face="happy" lie={0} sit={0} swing={0} armL={[-1.25, 0, 0.3]} armR={[-1.25, 0, -0.3]} nod={0.1} shake={0} />
        <group position={[0, 1.15, 1.05]} scale={0.55}><Chip mood={f > 24 ? "wow" : "sleep"} /></group>
      </ThreeCanvas>
    </foreignObject>
  );
};
