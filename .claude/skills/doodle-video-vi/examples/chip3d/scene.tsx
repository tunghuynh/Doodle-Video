import React, {useMemo} from "react";
import {interpolate, Easing, useCurrentFrame} from "remotion";
import {ThreeCanvas} from "@remotion/three";
import * as THREE from "three";
import {useThree} from "@react-three/fiber";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {DoodleCanvas, HandText, Heart, INK, PAPER, clamp, popIn, fade} from "../doodle-kit";
import {lineFrame} from "../timeline";

// ===== Vật liệu mềm kiểu đồ chơi đất sét: không viền, có đổ bóng thật =====
type V3 = [number, number, number];
const Soft: React.FC<{
  geo: THREE.BufferGeometry; color: string; position?: V3; rotation?: V3; scale?: V3;
  glow?: boolean; noShadow?: boolean; rough?: number; sheen?: boolean; map?: THREE.Texture;
}> = ({geo, color, position, rotation, scale, glow, noShadow, rough = 0.75, sheen, map}) => (
  <mesh geometry={geo} position={position} rotation={rotation} scale={scale} castShadow={!glow && !noShadow} receiveShadow={!glow}>
    {glow ? <meshBasicMaterial color={color} />
      : sheen ? <meshPhysicalMaterial color={color} roughness={0.9} sheen={0.7} sheenRoughness={0.5} sheenColor="#fff1dc" />
      : <meshStandardMaterial color={color} roughness={rough} map={map ?? null} />}
  </mesh>
);

const ball = new THREE.SphereGeometry(1, 72, 52);
const smallBall = new THREE.SphereGeometry(1, 40, 30);

// ===== Mặt: vẽ 2D lên canvas rồi dán lên đầu 3D =====
type Mood = "sleep" | "open" | "wow" | "happy";
const faces: Record<string, THREE.Texture> = {};
const face = (mood: Mood) => {
  if (faces[mood]) return faces[mood];
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.lineCap = g.lineJoin = "round";
  const stroke = (w: number, fn: () => void, col = "#4a2c22") => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); fn(); g.stroke(); };
  const dot = (x: number, y: number, rx: number, ry: number, col: string) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  dot(100, 305, 48, 30, "rgba(255,120,150,.55)");
  dot(412, 305, 48, 30, "rgba(255,120,150,.55)");
  for (const x of [170, 342]) {
    if (mood === "sleep") stroke(14, () => { g.moveTo(x - 38, 232); g.quadraticCurveTo(x, 266, x + 38, 232); });
    else if (mood === "happy") stroke(15, () => { g.moveTo(x - 38, 252); g.quadraticCurveTo(x, 198, x + 38, 252); });
    else {
      const r = mood === "wow" ? 54 : 48;
      dot(x, 232, r, r * 1.14, "#2e1a14");
      dot(x + 15, 210, r * 0.36, r * 0.36, "#fff");
      dot(x - 17, 257, r * 0.18, r * 0.18, "#fff");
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

/** Nặn hình cầu thành đầu chibi: bè ngang, má phính, cằm ngắn. */
const chibi = <T extends THREE.BufferGeometry>(g: T, k = 1): T => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const cheek = Math.exp(-(((y + 0.38) / 0.3) ** 2));
    p.setXYZ(i, x * (1 + k * (0.1 + 0.1 * cheek)), y * (y < 0 ? 1 - k * 0.15 : 1 - k * 0.03), z * (1 + k * (0.05 * cheek - 0.04)));
  }
  g.computeVertexNormals();
  return g;
};

// ===== Chíp =====
// màu lông chuyển mượt: lưng cam, thân kem, bụng và quanh mõm trắng
const fur = (() => {
  const g = new THREE.SphereGeometry(1, 96, 72);
  const p = g.attributes.position;
  const col: number[] = [];
  const cream = new THREE.Color("#ffdc9e"), orange = new THREE.Color("#f4a94f"), white = new THREE.Color("#fff8ea");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const top = THREE.MathUtils.smoothstep(y - Math.max(0, z) * 0.35 + Math.abs(x) * 0.08, 0.3, 0.55);
    const belly = 1 - THREE.MathUtils.smoothstep(Math.hypot(x * 0.95, (y + 0.42) * 1.05, z - 0.85), 0.55, 0.85);
    const c = cream.clone().lerp(orange, top).lerp(white, belly);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return chibi(g, 0.8);
})();
const Chip: React.FC<{mood: Mood; wave?: number; run?: number; breathe?: number}> = ({mood, wave = 0, run = 0, breathe = 0}) => (
  <group scale={[1 + breathe * 0.025, 1 - breathe * 0.025, 1]}>
    {[-1, 1].map((s) => (
      <group key={s}>
        <Soft geo={smallBall} color="#f2b766" position={[s * 0.68, 1.82, -0.05]} scale={[0.34, 0.36, 0.2]} />
        <Soft geo={smallBall} color="#ffb3bd" position={[s * 0.68, 1.81, 0.15]} scale={[0.19, 0.21, 0.08]} />
      </group>
    ))}
    <group position={[0, 0.98, 0]} scale={[1.08, 0.98, 0.95]}>
      <mesh geometry={fur} castShadow receiveShadow>
        <meshPhysicalMaterial vertexColors roughness={0.95} sheen={0.8} sheenRoughness={0.45} sheenColor="#fff3df" />
      </mesh>
      <Soft geo={smallBall} color="#f4a94f" sheen position={[0, 0.98, 0.05]} rotation={[0.2, 0, -0.35]} scale={[0.13, 0.2, 0.13]} />
      <Soft geo={smallBall} color="#fff6e6" sheen position={[0, -0.45, -0.98]} scale={[0.22, 0.22, 0.22]} />
      <mesh geometry={chipFacePatch} scale={1.04} renderOrder={2}>
        <meshBasicMaterial map={face(mood)} transparent depthWrite={false} />
      </mesh>
    </group>
    {[-1, 1].map((s) => {
      const up = s === 1 ? wave : 0;
      const step = Math.sin(run + (s === 1 ? 0 : Math.PI)) * (run ? 0.28 : 0);
      return (
        <group key={s}>
          <Soft geo={smallBall} color="#fff8ea"
            position={[s * (0.34 + up * 0.72), 0.55 + up * 0.55 + step * 0.4, 1.0 - up * 0.2 + step * 0.3]}
            scale={[0.16, 0.14, 0.14]} />
          <Soft geo={smallBall} color="#ffb3bd" position={[s * 0.48 + step * s * 0.3, 0.08 + Math.max(0, -step) * 0.5, 0.55 - step]} scale={[0.27, 0.14, 0.33]} />
        </group>
      );
    })}
  </group>
);

const chipFacePatch = chibi(facePatch.clone(), 0.8);
const headGeo = chibi(new THREE.SphereGeometry(1, 96, 72));
const girlFacePatch = chibi(new THREE.SphereGeometry(1.012, 64, 48, Math.PI / 2 - 1.0, 2.0, Math.PI / 2 - 0.85, 1.85));

/** Mái tóc liền một mảng: mái bằng lượn sóng phía trước, ôm hai bên má và gáy, có vệt bóng. */
const hairGeo = (() => {
  const NA = 160, NV = 48;
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const base = new THREE.Color("#4a2b22"), shine = new THREE.Color("#a56a4c");
  const ss = THREE.MathUtils.smoothstep;
  for (let i = 0; i <= NA; i++) {
    const a = (i / NA) * Math.PI * 2 - Math.PI; // 0 = chính diện
    const front = 1.12 + 0.14 * Math.pow(1 - Math.abs(Math.sin(a * 3.6 + 0.35)), 1.6) - 0.1 * Math.exp(-(((a + 0.3) / 0.16) ** 2));
    const side = 2.2 + 0.08 * Math.sin(a * 9);
    const lim = THREE.MathUtils.lerp(front, side, ss(Math.abs(a), 0.86, 1.12));
    for (let j = 0; j <= NV; j++) {
      const v = j / NV, t = v * lim;
      const r = 1.13 - 0.1 * ss(v, 0.8, 1);
      pos.push(r * Math.sin(t) * Math.sin(a), r * Math.cos(t), r * Math.sin(t) * Math.cos(a));
      const band = Math.exp(-(((t - 0.62 - 0.05 * Math.sin(a * 11)) / 0.09) ** 2)) * (0.55 + 0.45 * Math.cos(a));
      const c = base.clone().lerp(shine, Math.max(0, band));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NA; i++) for (let j = 0; j < NV; j++) {
    const k = i * (NV + 1) + j;
    idx.push(k, k + 1, k + NV + 1, k + 1, k + NV + 2, k + NV + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return chibi(g, 0.8);
})();

// ===== Bé gái Na (chibi, có khớp vai/hông) =====
type Face = "open" | "closed" | "angry" | "happy";
const gfaces: Record<string, THREE.Texture> = {};
const girlFace = (mood: Face) => {
  if (gfaces[mood]) return gfaces[mood];
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.lineCap = g.lineJoin = "round";
  const stroke = (w: number, fn: () => void, col = "#4a2c22") => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); fn(); g.stroke(); };
  const oval = (x: number, y: number, rx: number, ry: number, col: string) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  for (const x of [112, 400]) {
    const gr = g.createRadialGradient(x, 352, 2, x, 352, 52);
    gr.addColorStop(0, "rgba(255,105,130,.75)"); gr.addColorStop(1, "rgba(255,105,130,0)");
    oval(x, 352, 56, 36, gr as unknown as string);
  }
  for (const s of [-1, 1]) {
    const x = 256 + s * 98, y = 288;
    if (mood === "closed" || mood === "happy") {
      const up = mood === "happy";
      stroke(15, () => { g.moveTo(x - 46, y + (up ? 14 : -4)); g.quadraticCurveTo(x, y + (up ? -44 : 36), x + 46, y + (up ? 14 : -4)); }, "#2e1a14");
      stroke(9, () => { g.moveTo(x + s * 42, y + (up ? 8 : 2)); g.lineTo(x + s * 62, y + (up ? -2 : 14)); }, "#2e1a14");
    } else {
      const ry = mood === "angry" ? 46 : 62;
      oval(x, y, 50, ry, "#2e1a14");
      const iris = g.createLinearGradient(x, y - ry, x, y + ry);
      iris.addColorStop(0.25, "#2e1a14"); iris.addColorStop(1, "#c4763e");
      oval(x, y + 4, 41, ry - 9, iris as unknown as string);
      oval(x, y + 2, 20, ry * 0.4, "#1c0f0b");
      oval(x + 17, y - ry * 0.42, 17, 19, "#fff");
      oval(x - 17, y + ry * 0.45, 9, 9, "#fff");
      oval(x + 6, y + ry * 0.66, 5, 5, "rgba(255,255,255,.8)");
      stroke(17, () => { g.moveTo(x - 52, y - ry * 0.55); g.quadraticCurveTo(x, y - ry - 24, x + 52, y - ry * 0.55); }, "#2e1a14");
      stroke(10, () => { g.moveTo(x + s * 46, y - ry * 0.66); g.lineTo(x + s * 68, y - ry * 0.9); }, "#2e1a14");
    }
    if (mood === "angry") stroke(13, () => { g.moveTo(x + s * 40, 184); g.lineTo(x - s * 36, 218); }, "#4a2f22");
  }
  if (mood === "happy") { oval(256, 372, 30, 24, "#b8354f"); oval(256, 383, 17, 10, "#ff8a9a"); stroke(7, () => g.ellipse(256, 372, 30, 24, 0, 0, Math.PI * 2)); }
  else if (mood === "angry") { oval(256, 382, 22, 24, "#7a2338"); stroke(7, () => g.ellipse(256, 382, 22, 24, 0, 0, Math.PI * 2)); }
  else stroke(9, () => { g.moveTo(236, 368); g.quadraticCurveTo(256, 388, 276, 368); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (gfaces[mood] = t);
};

const limb = new THREE.CapsuleGeometry(0.21, 0.55, 12, 32);
const legGeo = new THREE.CapsuleGeometry(0.25, 0.42, 12, 32);
const hairCap = new THREE.SphereGeometry(1.08, 72, 40, 0, Math.PI * 2, 0, 1.2);
const hairBack = new THREE.SphereGeometry(1.075, 72, 48, Math.PI, Math.PI, 0, 2.1);
const SKIN = "#ffe4cf", HAIR = "#4a2b22", SHIRT = "#ff7fa3", RIBBON = "#ffd93d";
const lathe = (pts: number[][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 64);
const dress = lathe([[0.001, 0.0], [0.78, -0.12], [0.86, -0.06], [0.82, 0.06], [0.66, 0.34], [0.46, 0.66], [0.4, 0.95], [0.38, 1.12], [0.26, 1.27], [0.001, 1.32]]);
const hemLine = new THREE.TorusGeometry(0.82, 0.055, 16, 96);

type Pose = {face: Face; lie: number; sit: number; swing: number; armL: V3; armR: V3; nod: number; shake: number; noLegs?: boolean};
const Arm: React.FC<{side: number; rot: V3}> = ({side, rot}) => (
  <group position={[side * 0.52, 1.05, 0]} rotation={rot}>
    <Soft geo={limb} color={SHIRT} position={[side * 0.04, -0.4, 0]} />
    <Soft geo={smallBall} color={SKIN} position={[side * 0.04, -0.93, 0]} scale={[0.22, 0.22, 0.22]} />
  </group>
);
const Girl: React.FC<Pose> = (p) => (
  <group position={[0, 1.0, 0]}>
    {!p.noLegs && [-1, 1].map((s) => (
      <group key={s} position={[s * 0.3, 0, 0]} rotation={[-Math.PI / 2 * Math.max(p.sit, p.lie) + s * p.swing, 0, 0]}>
        <Soft geo={legGeo} color={SKIN} position={[0, -0.4, 0]} scale={[0.82, 1, 0.82]} />
        <Soft geo={smallBall} color="#fff" position={[0, -0.72, 0.02]} scale={[0.22, 0.17, 0.22]} />
        <Soft geo={smallBall} color="#e8486c" position={[0, -0.87, 0.12]} scale={[0.26, 0.17, 0.37]} />
      </group>
    ))}
    <group rotation={[(-Math.PI / 2) * p.lie, 0, 0]}>
      <Soft geo={dress} color={SHIRT} sheen={false} position={[0, -0.04, 0]} />
      <Soft geo={hemLine} color="#fff" position={[0, -0.09, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <Soft geo={smallBall} color="#fff" position={[-0.17, 1.17, 0.31]} rotation={[0.5, 0, -0.45]} scale={[0.22, 0.1, 0.12]} />
      <Soft geo={smallBall} color="#fff" position={[0.17, 1.17, 0.31]} rotation={[0.5, 0, 0.45]} scale={[0.22, 0.1, 0.12]} />
      <Arm side={-1} rot={p.armL} />
      <Arm side={1} rot={p.armR} />
      <group position={[0, 2.15, 0]} rotation={[p.nod, p.shake, 0]}>
        <mesh geometry={headGeo} castShadow>
          <meshStandardMaterial color={SKIN} roughness={0.6} emissive="#ffac8a" emissiveIntensity={0.2} />
        </mesh>
        <mesh geometry={girlFacePatch} scale={1.004} renderOrder={2}>
          <meshBasicMaterial map={girlFace(p.face)} transparent depthWrite={false} />
        </mesh>
        <mesh geometry={hairGeo} castShadow>
          <meshStandardMaterial vertexColors roughness={0.55} side={THREE.DoubleSide} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 1.12, 0.42, -0.25]} rotation={[0, 0, s * 0.12]}>
            <Soft geo={smallBall} color={HAIR} position={[s * 0.3, -0.38, 0]} rotation={[0, 0, s * 0.42]} scale={[0.36, 0.62, 0.36]} />
            <Soft geo={smallBall} color={HAIR} position={[s * 0.52, -0.9, 0.02]} rotation={[0, 0, s * 0.15]} scale={[0.22, 0.34, 0.22]} />
            <Soft geo={smallBall} color={RIBBON} position={[s * 0.1, 0.05, 0.08]} scale={[0.16, 0.16, 0.16]} />
            {[-1, 1].map((k) => <Soft key={k} geo={smallBall} color={RIBBON} position={[s * 0.1 + k * 0.23, 0.11, 0.1]} rotation={[0, 0, k * 0.5]} scale={[0.22, 0.14, 0.1]} />)}
          </group>
        ))}
      </group>
    </group>
  </group>
);

// ===== Bánh xe =====
const rim = new THREE.TorusGeometry(1.15, 0.085, 24, 128);
const spoke = new THREE.CylinderGeometry(0.03, 0.03, 2.25, 10);
const post = new THREE.CylinderGeometry(0.07, 0.1, 1.45, 12);
const Wheel: React.FC<{spin: number}> = ({spin}) => (
  <group>
    <group position={[0, 1.27, -0.45]} rotation={[0, 0, -spin]}>
      <Soft geo={rim} color="#c98f66" />
      {[0, 1, 2, 3].map((i) => <Soft key={i} geo={spoke} color="#e3b48c" rotation={[0, 0, (i * Math.PI) / 4]} />)}
    </group>
    <group position={[0, 1.27, 0.55]} rotation={[0, 0, -spin]}>
      <Soft geo={rim} color="#c98f66" />
    </group>
    {[-1, 1].map((s) => <Soft key={s} geo={post} color="#8ecae6" position={[s * 0.33, 0.62, -0.62]} rotation={[0, 0, s * 0.45]} />)}
    <Soft geo={smallBall} color="#ff8fab" position={[0, 1.27, -0.5]} scale={[0.15, 0.15, 0.15]} />
  </group>
);

// ===== Căn phòng =====
const box = (w: number, h: number, d: number, r = 0.12) => new RoundedBoxGeometry(w, h, d, 8, Math.min(r * 1.8, Math.min(w, h, d) * 0.48));
const bedBase = box(3.3, 0.7, 5.2), headboard = box(3.5, 2.1, 0.3), pillow = box(2.3, 0.45, 1.2, 0.2), blanket = box(3.4, 0.55, 2.9, 0.24);
const skirtBack = box(60, 0.34, 0.14, 0.06), skirtSide = box(0.14, 0.34, 20, 0.06);
const winFrame = box(3.1, 2.8, 0.14, 0.06), winGlass = box(2.75, 2.45, 0.16, 0.04), winBarV = box(0.13, 2.5, 0.2, 0.04), winBarH = box(2.8, 0.13, 0.2, 0.04);
const shelf = box(2.6, 0.18, 0.7, 0.05), book = box(0.26, 0.85, 0.5, 0.04), plate = box(0.55, 0.75, 0.12, 0.05), rocker = box(0.22, 0.34, 0.14, 0.05);
const rug = new THREE.CylinderGeometry(2.1, 2.15, 0.08, 56);
const cord = new THREE.CylinderGeometry(0.025, 0.025, 5, 8);
const shadeGeo = new THREE.CylinderGeometry(0.3, 0.95, 0.75, 32);
const pot = new THREE.CylinderGeometry(0.45, 0.32, 0.7, 24);
const seed = new THREE.SphereGeometry(1, 14, 10);
const planks = (() => {
  if (typeof document === "undefined") return null as unknown as THREE.Texture;
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d")!;
  const tones = ["#e7bd8a", "#e2b581", "#eac393", "#dfb07c"];
  for (let i = 0; i < 8; i++) for (let j = -1; j < 3; j++) {
    const y = j * 512 + ((i * 197) % 512);
    g.fillStyle = tones[(i * 3 + j + 5) % 4];
    g.fillRect(i * 128, y, 128, 512);
    g.fillStyle = "rgba(120,75,35,.28)";
    g.fillRect(i * 128, y, 128, 3);
    g.fillRect(i * 128, y, 3, 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 3.4);
  t.anisotropy = 8;
  return t;
})();
const mix = (a: string, b: string, t: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

const Room: React.FC<{night: number}> = ({night}) => (
  <group>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 4]} receiveShadow>
      <planeGeometry args={[60, 40]} />
      <meshStandardMaterial map={planks} roughness={0.65} />
    </mesh>
    <mesh position={[0, 10, -6]} receiveShadow>
      <planeGeometry args={[60, 20]} />
      <meshStandardMaterial color="#ffeecf" roughness={0.95} />
    </mesh>
    <mesh position={[-7.2, 10, 4]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
      <planeGeometry args={[20, 20]} />
      <meshStandardMaterial color="#fae2bb" roughness={0.95} />
    </mesh>
    <Soft geo={skirtBack} color="#fff6e6" position={[0, 0.17, -5.93]} />
    <Soft geo={skirtSide} color="#fff6e6" position={[-7.13, 0.17, 4]} />
    {/* cửa sổ: ngày có mặt trời, đêm có trăng */}
    <group position={[2.4, 4.6, -5.9]}>
      <Soft geo={winFrame} color="#fff" />
      <Soft geo={winGlass} color={mix("#9fd8ff", "#26305c", night)} glow position={[0, 0, 0.03]} />
      <Soft geo={ball} color={night > 0.5 ? "#fff1a8" : "#ffd93d"} glow position={[0.65, 0.55, 0.12]} scale={[0.36, 0.36, 0.05]} />
      {night > 0.5 ? <Soft geo={ball} color="#26305c" glow position={[0.83, 0.68, 0.17]} scale={[0.3, 0.3, 0.03]} /> : null}
      <Soft geo={winBarV} color="#fff" position={[0, 0, 0.1]} />
      <Soft geo={winBarH} color="#fff" position={[0, 0, 0.1]} />
    </group>
    <group position={[-0.55, 2.7, -5.9]}>
      <Soft geo={plate} color="#fff" />
      <Soft geo={rocker} color="#e8604c" position={[0, 0, 0.12]} rotation={[night > 0.5 ? 0.35 : -0.35, 0, 0]} />
    </group>
    <group position={[-4.4, 5.6, -5.6]}>
      <Soft geo={shelf} color="#c98f66" />
      {["#e8604c", "#5b9be0", "#9bd47a", "#ffd93d"].map((c, i) => <Soft key={c} geo={book} color={c} position={[-0.8 + i * 0.35, 0.52, 0]} rotation={[0, 0, i === 3 ? 0.25 : 0]} />)}
    </group>
    <group position={[5.6, 0, -4.6]}>
      <Soft geo={pot} color="#e8855c" position={[0, 0.35, 0]} />
      {[[0, 1.35, 0, 0.55], [-0.4, 1.0, 0.1, 0.4], [0.42, 1.05, 0, 0.42]].map(([x, y, z, r], i) => <Soft key={i} geo={ball} color="#7cc46a" position={[x, y, z]} scale={[r, r * 1.15, r]} />)}
    </group>
    <group position={[-4.6, 0, -3.3]}>
      <Soft geo={bedBase} color="#c98f66" position={[0, 0.4, 0]} />
      <Soft geo={headboard} color="#b47a52" position={[0, 1.05, -2.5]} />
      <Soft geo={pillow} color="#fff" position={[0, 0.98, -1.75]} />
    </group>
    <group position={[4.6, 0, 0.1]}>
      <Soft geo={pot} color="#c98f66" position={[0, 0.22, 0]} scale={[0.6, 0.6, 0.6]} />
      <Soft geo={smallBall} color={night > 0.5 ? "#ffd08a" : "#fff0d8"} glow={night > 0.5} noShadow position={[0, 0.78, 0]} scale={[0.34, 0.38, 0.34]} />
    </group>
    <Soft geo={rug} color="#ffb3bd" position={[2.1, 0.05, -0.8]} />
    {[[0.7, 0.3], [0.95, -0.15], [0.45, -0.3]].map(([x, z], i) => <Soft key={i} geo={seed} color="#d99a4e" position={[x, 0.16, z]} rotation={[0, i, 0.3]} scale={[0.14, 0.08, 0.09]} />)}
    <group position={[0, 7.4, -2.5]}>
      <Soft geo={cord} noShadow color={INK} position={[0, 2.8, 0]} />
      <Soft geo={shadeGeo} noShadow color="#ffd93d" />
      <Soft geo={smallBall} color={night > 0.5 ? "#77779a" : "#fff6b0"} glow position={[0, -0.45, 0]} scale={[0.32, 0.32, 0.32]} />
    </group>
  </group>
);

/** Bóng tiếp đất: vệt mờ dần ngay dưới chân để vật thể "dính" xuống sàn. */
const blobTex = (() => {
  if (typeof document === "undefined") return null as unknown as THREE.Texture;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, "rgba(60,30,20,.55)"); gr.addColorStop(0.55, "rgba(60,30,20,.3)"); gr.addColorStop(1, "rgba(60,30,20,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();
const Contact: React.FC<{x: number; z: number; r: number; y?: number}> = ({x, z, r, y = 0.11}) => (
  <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]}>
    <planeGeometry args={[r * 2, r * 2]} />
    <meshBasicMaterial map={blobTex} transparent depthWrite={false} />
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

  // --- Na: vị trí x, z, hướng quay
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
  const girlY = onBed * 0.05 + (walking ? Math.abs(Math.cos(f * 0.55)) * 0.12 : 0) - crouch * 0.55 + joy;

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
  cx += (handX - cx) * lift; cz += (handZ - cz) * lift; cy += (girlY + 1.25 - cy) * lift;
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
        <ThreeCanvas width={720} height={1280} camera={{fov: 40}} shadows="soft" gl={{toneMapping: THREE.NeutralToneMapping}}>
          <color attach="background" args={[mix("#fbe7c4", "#3a406b", night)]} />
          <Rig pos={[cam[0], cam[1], cam[2]]} look={[cam[3], cam[4], cam[5]]} />
          <hemisphereLight args={[mix("#fff3e4", "#8496e8", night), mix("#c98f62", "#2c2450", night), 1.25 - night * 0.55]} />
          {/* nắng / trăng xiên từ một bên để bóng đổ rõ */}
          <directionalLight
            position={[8, 10, 5.5]} intensity={2.3 - night * 1.45} color={mix("#ffe0b0", "#9fb4ff", night)} castShadow
            shadow-mapSize={[2048, 2048]} shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={11}
            shadow-camera-bottom={-9} shadow-radius={4} shadow-bias={-0.0003} shadow-normalBias={0.035}
          />
          {/* ánh viền phía sau cho nhân vật tách khỏi tường */}
          <directionalLight position={[-7, 6, -2]} intensity={0.55 + night * 0.25} color={mix("#cfe4ff", "#7f8cff", night)} />
          {/* đèn ngủ ấm cạnh bánh xe, có đổ bóng */}
          <pointLight position={[4.3, 2.3, 0.9]} intensity={night * 30} color="#ffa95c" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.002} shadow-normalBias={0.04} />
          <pointLight position={[-2.6, 4.2, -2.0]} intensity={night * 4} color="#ffc58a" />
          <directionalLight position={[cam[0], cam[1] - 1, cam[2]]} intensity={0.35 + night * 0.25} color="#ffe6d6" />
          <Room night={night} />
          <Contact x={WX} z={WZ - 0.1} r={1.3} />
          {lift < 0.5 ? <Contact x={cx} z={cz} r={0.75} /> : null}
          {onBed < 0.5 ? <Contact x={bx} z={bz} r={1.0} /> : null}
          <group position={[WX, 0.08, WZ]}><Wheel spin={spin} /></group>
          <group position={[cx, cy, cz]} scale={0.55} rotation={[0, lift > 0 ? heading * lift : 0, 0]}>
            <Chip mood={mood} run={running ? f * 0.8 : 0} breathe={mood === "sleep" ? Math.sin(f / 9) : 0} wave={f > v5e ? 0.7 + Math.sin(f * 0.45) * 0.3 : 0} />
          </group>
          <group position={[bx, girlY, bz]} rotation={[0, heading, 0]}><Girl {...pose} noLegs={f > inBed + 4 && f < wake + 16} /></group>
          {/* chăn đắp khi nằm */}
          {f > inBed + 4 && f < wake + 16 ? <Soft geo={blanket} color="#8ecae6" position={[-4.6, 1.3 + Math.sin(f / 12) * 0.02, -1.95]} scale={[1, 1.6, 1.05]} /> : <Soft geo={blanket} color="#8ecae6" position={[-4.6, 0.85, -1.45]} scale={[1, 0.6, 0.75]} />}
        </ThreeCanvas>
      </foreignObject>
      <defs>
        <radialGradient id="vig" cx="50%" cy="45%" r="75%">
          <stop offset="55%" stopColor="#2a1220" stopOpacity="0" />
          <stop offset="100%" stopColor="#2a1220" stopOpacity="0.38" />
        </radialGradient>
      </defs>
      <rect width={720} height={1280} fill="url(#vig)" />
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
      <ThreeCanvas width={600} height={580} camera={{fov: 30}} shadows="soft" gl={{toneMapping: THREE.NeutralToneMapping}}>
        <Rig pos={[Math.sin(f / 40 - 0.6) * 3.6, 3.2, 8.8]} look={[0, 2.05, 0]} />
        <hemisphereLight args={["#fff3e4", "#c98f62", 1.5]} />
        <directionalLight position={[6, 7, 6]} intensity={2.1} color="#ffe0b0" castShadow shadow-mapSize={[1024, 1024]} shadow-normalBias={0.03} />
        <directionalLight position={[-6, 4, -3]} intensity={0.9} color="#cfe4ff" />
        <directionalLight position={[0, 1, 9]} intensity={0.7} color="#ffe6d6" />
        <Girl face="happy" lie={0} sit={0} swing={0} armL={[-1.25, 0, 0.3]} armR={[-1.25, 0, -0.3]} nod={0.1} shake={0} />
        <group position={[0, 1.15, 1.05]} scale={0.55}><Chip mood={f > 24 ? "wow" : "sleep"} /></group>
      </ThreeCanvas>
    </foreignObject>
  );
};
