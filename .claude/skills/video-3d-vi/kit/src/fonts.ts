import {continueRender, delayRender} from "remotion";
import latin from "@fontsource/pangolin/files/pangolin-latin-400-normal.woff2";
import viet from "@fontsource/pangolin/files/pangolin-vietnamese-400-normal.woff2";

/** Font chữ viết tay (Pangolin, có đủ dấu tiếng Việt). Đóng gói sẵn trong node_modules, không cần mạng. */
export const FONT_HAND = "'Pangolin', 'Inter', 'Fira Sans', sans-serif";

const RANGE_LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const RANGE_VI =
  "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB";

if (typeof document !== "undefined") {
  const handle = delayRender("font Pangolin");
  Promise.all(
    [
      [latin, RANGE_LATIN],
      [viet, RANGE_VI],
    ].map(([url, unicodeRange]) =>
      new FontFace("Pangolin", `url(${url})`, {unicodeRange, weight: "400"}).load().then((f) => document.fonts.add(f))
    )
  )
    .then(() => continueRender(handle))
    .catch(() => continueRender(handle)); // lỗi font thì rơi về font dự phòng, không treo render
}
