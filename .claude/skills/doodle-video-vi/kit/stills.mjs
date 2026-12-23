// Xuất nhiều khung hình xem thử chỉ với MỘT lần bundle.
// node stills.mjs <outDir> <scale> <browserPath|-> <frame> [frame...]
import path from "node:path";
import {bundle} from "@remotion/bundler";
import {renderStill, selectComposition} from "@remotion/renderer";

const [outDir, scale, browser, ...frames] = process.argv.slice(2);
const browserExecutable = browser && browser !== "-" ? browser : undefined;

const gl = process.env.DOODLE_GL;
const chromiumOptions = gl && gl !== "-" ? {gl} : {};
const serveUrl = await bundle({entryPoint: path.resolve("src/index.ts")});
const composition = await selectComposition({serveUrl, id: "Video", browserExecutable, chromiumOptions});
for (const f of frames) {
  const output = path.join(outDir, `still-${f}.png`);
  await renderStill({composition, serveUrl, frame: Number(f), output, scale: Number(scale) || 1, browserExecutable, chromiumOptions});
  console.log(output);
}
