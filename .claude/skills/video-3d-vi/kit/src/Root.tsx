import React from "react";
import {AbsoluteFill, Composition, Sequence, useVideoConfig} from "remotion";
import meta from "./video/meta.json";
import {Scene} from "./video/scene";
import {CoverCard} from "./cover";
import {TL} from "./timeline";

// Cover (hook) chạy trước; Scene bắt đầu sau cover và có khung 0 riêng
// (lineFrame() đã trừ phần cover nên scene.tsx không phải quan tâm).
const Video: React.FC = () => {
  const {durationInFrames} = useVideoConfig();
  const c = TL.coverFrames;
  if (!c) return <Scene />;
  return (
    <AbsoluteFill>
      <Sequence from={c} durationInFrames={durationInFrames - c}>
        <Scene />
      </Sequence>
      <Sequence from={0} durationInFrames={c + 8}>
        <CoverCard />
      </Sequence>
    </AbsoluteFill>
  );
};

// Composition cố định id "Video". Kích thước/độ dài lấy từ meta.json của từng video.
export const Root: React.FC = () => (
  <Composition
    id="Video"
    component={Video}
    durationInFrames={meta.durationInFrames}
    fps={meta.fps}
    width={meta.width}
    height={meta.height}
  />
);
